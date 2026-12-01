import calendar
import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal, NamedTuple
from zoneinfo import ZoneInfo

from fastapi import Depends
from redis.asyncio import Redis
from sqlalchemy import Select, and_, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session, utcnow
from app.core.email import Mailer
from app.core.error_codes import ErrorCode
from app.core.errors import AppError
from app.core.redis import utils as kv
from app.core.redis.session import RedisDep
from app.modules.auth.service import CurrentUser, User, VerifiedUser, contacts
from app.modules.billing.models import Pause
from app.modules.billing.schemas import PauseStatusOut
from app.modules.exams import service as exams
from app.modules.srs import service as srs

logger = logging.getLogger("cardfeed.billing")

MIN_PAUSE = timedelta(days=15)
MAX_PAUSE_MONTHS = 6
PAUSE_COOLDOWN = timedelta(days=30)
NOTICE_7D = timedelta(days=7)
NOTICE_24H = timedelta(hours=24)
# Each auto-resumed user loads all of their card states, so batches stay small.
JOB_BATCH = 100

Db = Annotated[AsyncSession, Depends(get_session)]
NoticeKind = Literal["7d", "24h"]


class AccountState(NamedTuple):
    plan: str
    paused: bool


def entitlement_key(user_id: uuid.UUID) -> str:
    return f"user:{user_id}:entitlement"


def _add_months(moment: datetime, months: int, time_zone: str) -> datetime:
    """Calendar months in the user's time zone; the day clamps to the month's end (Aug 31 -> Feb 28)."""
    local = moment.astimezone(ZoneInfo(time_zone))
    index = local.month - 1 + months
    year, month = local.year + index // 12, index % 12 + 1
    day = min(local.day, calendar.monthrange(year, month)[1])
    return local.replace(year=year, month=month, day=day).astimezone(UTC)


def _open_pause(user_id: uuid.UUID) -> Select[Pause]:
    return select(Pause).where(Pause.user_id == user_id, Pause.resumed_at.is_(None))


# The lock plus the `resumed_at IS NULL` filter, re-read under the lock, keep two resume paths from shifting
# the same user's cards twice.
async def _lock_open_pause(db: AsyncSession, user_id: uuid.UUID) -> Pause | None:
    return await db.scalar(_open_pause(user_id).with_for_update().execution_options(populate_existing=True))


async def _finish(db: AsyncSession, redis: Redis, pause: Pause, now: datetime) -> None:
    """Ends a locked pause; an automatic resume counts from `max_resume_at`, not from when it runs."""
    resumed_at = min(now, pause.max_resume_at)
    pause.resumed_at = resumed_at
    await srs.shift_due(db, {pause.user_id: resumed_at - pause.paused_at})
    await db.commit()
    await kv.delete(redis, entitlement_key(pause.user_id))


async def _current_pause(db: AsyncSession, redis: Redis, user_id: uuid.UUID, now: datetime) -> Pause | None:
    """The open pause, after resuming it on the spot when `max_resume_at` has passed."""
    pause = await db.scalar(_open_pause(user_id))
    if pause is None or now < pause.max_resume_at:
        return pause
    locked = await _lock_open_pause(db, user_id)
    if locked is not None:
        await _finish(db, redis, locked, now)
    return None


async def _can_pause(db: AsyncSession, user: User, now: datetime) -> bool:
    if user.plan != "vip":
        return False
    last_resume = await db.scalar(select(func.max(Pause.resumed_at)).where(Pause.user_id == user.id))
    return last_resume is None or now >= last_resume + PAUSE_COOLDOWN


async def _status_out(db: AsyncSession, user: User, pause: Pause | None, now: datetime) -> PauseStatusOut:
    plan = user.plan.value
    if pause is not None:
        return PauseStatusOut(
            plan=plan,
            status="paused",
            can_pause=False,
            can_resume=now >= pause.min_resume_at,
            paused_at=pause.paused_at,
            min_resume_at=pause.min_resume_at,
            max_resume_at=pause.max_resume_at,
        )
    if (
        user.email_verified
        and await _can_pause(db, user, now)
        and not await exams.has_open_attempt(db, user.id, now)
    ):
        return PauseStatusOut(
            plan=plan,
            status="active",
            can_pause=True,
            can_resume=False,
            paused_at=None,
            min_resume_at=now + MIN_PAUSE,
            max_resume_at=_add_months(now, MAX_PAUSE_MONTHS, user.time_zone),
        )
    return PauseStatusOut(
        plan=plan,
        status="active",
        can_pause=False,
        can_resume=False,
        paused_at=None,
        min_resume_at=None,
        max_resume_at=None,
    )


async def status(db: AsyncSession, redis: Redis, user: User) -> PauseStatusOut:
    now = utcnow()
    return await _status_out(db, user, await _current_pause(db, redis, user.id, now), now)


async def pause(db: AsyncSession, redis: Redis, user: User) -> PauseStatusOut:
    now = utcnow()
    if await _current_pause(db, redis, user.id, now) is not None:
        raise AppError(ErrorCode.ALREADY_PAUSED)
    if not await _can_pause(db, user, now):
        raise AppError(ErrorCode.PAUSE_NOT_ALLOWED)
    if await exams.has_open_attempt(db, user.id, now):
        raise AppError(ErrorCode.EXAM_ATTEMPT_OPEN)
    record = Pause(
        user_id=user.id,
        paused_at=now,
        pause_terms_accepted_at=now,
        min_resume_at=now + MIN_PAUSE,
        max_resume_at=_add_months(now, MAX_PAUSE_MONTHS, user.time_zone),
        created_at=now,
    )
    db.add(record)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise AppError(ErrorCode.ALREADY_PAUSED) from exc
    await kv.delete(redis, entitlement_key(user.id))
    return await _status_out(db, user, record, now)


async def resume(db: AsyncSession, redis: Redis, user: User) -> PauseStatusOut:
    now = utcnow()
    record = await _lock_open_pause(db, user.id)
    if record is None:
        await db.rollback()
        raise AppError(ErrorCode.NOT_PAUSED)
    if now < record.min_resume_at:
        await db.rollback()
        raise AppError(ErrorCode.PAUSE_MIN_DURATION_NOT_REACHED)
    await _finish(db, redis, record, now)
    return await _status_out(db, user, None, now)


async def active_user(user: CurrentUser, db: Db, redis: RedisDep) -> User:
    """CurrentUser whose account is not paused (BR-010); a pause past `max_resume_at` ends here."""
    if await _current_pause(db, redis, user.id, utcnow()) is not None:
        raise AppError(ErrorCode.ACCOUNT_PAUSED)
    return user


async def active_verified_user(user: VerifiedUser, db: Db, redis: RedisDep) -> User:
    """VerifiedUser (BR-013) whose account is not paused (BR-010); for routes that call the AI."""
    return await active_user(user, db, redis)


ActiveUser = Annotated[User, Depends(active_user)]
ActiveVerifiedUser = Annotated[User, Depends(active_verified_user)]


async def account_state(db: AsyncSession, user: User) -> AccountState:
    """Plan and pause flag for the quota module, which gives a paused account 0 audio (BR-008)."""
    max_resume_at = await db.scalar(
        select(Pause.max_resume_at).where(Pause.user_id == user.id, Pause.resumed_at.is_(None))
    )
    return AccountState(plan=user.plan.value, paused=max_resume_at is not None and utcnow() < max_resume_at)


async def send_pause_notice(
    mailer: Mailer, email: str, time_zone: str, kind: NoticeKind, max_resume_at: datetime
) -> bool:
    when = max_resume_at.astimezone(ZoneInfo(time_zone)).strftime("%Y-%m-%d %H:%M")
    left = "7 days" if kind == "7d" else "24 hours"
    return await mailer.send(
        email,
        f"Your pause ends in {left}",
        f"Your cardfeed pause ends on {when} ({time_zone}). The account resumes on its own then, and your "
        "review dates move forward by the paused time.\nYou can resume earlier from your account page.",
    )


async def _auto_resume(db: AsyncSession, redis: Redis, now: datetime) -> int:
    resumed = 0
    while True:
        rows = (
            await db.execute(
                select(Pause.id, Pause.user_id, Pause.paused_at, Pause.max_resume_at)
                .where(Pause.resumed_at.is_(None), Pause.max_resume_at <= now)
                .order_by(Pause.max_resume_at)
                .limit(JOB_BATCH)
                .with_for_update(skip_locked=True)
            )
        ).all()
        if not rows:
            return resumed
        await db.execute(update(Pause), [{"id": r.id, "resumed_at": r.max_resume_at} for r in rows])
        await srs.shift_due(db, {r.user_id: r.max_resume_at - r.paused_at for r in rows})
        await db.commit()
        await kv.delete(redis, *(entitlement_key(r.user_id) for r in rows))
        resumed += len(rows)


async def _send_notices(db: AsyncSession, mailer: Mailer, now: datetime) -> int:
    sent = 0
    after: uuid.UUID | None = None
    while True:
        query = (
            select(
                Pause.id,
                Pause.user_id,
                Pause.max_resume_at,
                Pause.notice_7d_sent_at,
                Pause.notice_24h_sent_at,
            )
            .where(
                Pause.resumed_at.is_(None),
                Pause.max_resume_at > now,
                or_(
                    and_(Pause.notice_7d_sent_at.is_(None), Pause.max_resume_at <= now + NOTICE_7D),
                    and_(Pause.notice_24h_sent_at.is_(None), Pause.max_resume_at <= now + NOTICE_24H),
                ),
            )
            .order_by(Pause.id)
            .limit(JOB_BATCH)
            .with_for_update(skip_locked=True)
        )
        # Keyset paging: a notice that failed stays unmarked for tomorrow without being picked again today.
        if after is not None:
            query = query.where(Pause.id > after)
        rows = (await db.execute(query)).all()
        if not rows:
            return sent
        after = rows[-1].id
        people = await contacts(db, [row.user_id for row in rows])
        marks: list[dict[str, object]] = []
        for row in rows:
            last_day = row.notice_24h_sent_at is None and row.max_resume_at <= now + NOTICE_24H
            kind: NoticeKind = "24h" if last_day else "7d"
            person = people.get(row.user_id)
            # Only a notice that went out is marked; a failed one is tried again by the next run.
            if person is None or not await send_pause_notice(mailer, *person, kind, row.max_resume_at):
                logger.warning("pause notice not sent user_id=%s kind=%s", row.user_id, kind)
                continue
            if last_day:
                seven = row.notice_7d_sent_at or now
                marks.append({"id": row.id, "notice_7d_sent_at": seven, "notice_24h_sent_at": now})
            else:
                marks.append({"id": row.id, "notice_7d_sent_at": now})
        if marks:
            await db.execute(update(Pause), marks)
        await db.commit()
        sent += len(marks)


async def run_daily(db: AsyncSession, redis: Redis, mailer: Mailer, now: datetime) -> None:
    """Daily job (BR-010): resumes pauses past `max_resume_at`, then sends the 7-day and 24-hour notices."""
    resumed = await _auto_resume(db, redis, now)
    notices = await _send_notices(db, mailer, now)
    logger.info("billing daily job resumed=%d notices=%d", resumed, notices)

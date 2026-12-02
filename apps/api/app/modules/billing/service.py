import calendar
import logging
import uuid
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal, NamedTuple
from zoneinfo import ZoneInfo

from fastapi import Depends
from redis.asyncio import Redis
from sqlalchemy import Select, and_, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session, utcnow
from app.core.email import Delivery, Mailer
from app.core.error_codes import ErrorCode
from app.core.errors import AppError
from app.core.redis import utils as kv
from app.core.redis.session import RedisDep
from app.modules.auth.service import CurrentUser, User, VerifiedUser, contacts
from app.modules.billing.models import Pause, PlanTier, Subscription, SubscriptionStatus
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
MAX_FAILED_NOTICES = 3
ENTITLEMENT_TTL = timedelta(minutes=5)

Db = Annotated[AsyncSession, Depends(get_session)]
NoticeKind = Literal["7d", "24h"]


class Entitlement(NamedTuple):
    plan: PlanTier
    status: SubscriptionStatus


VIP_ACTIVE = Entitlement(PlanTier.vip, SubscriptionStatus.active)


class AccountState(NamedTuple):
    plan: str
    paused: bool


def entitlement_key(user_id: uuid.UUID) -> str:
    return f"user:{user_id}:entitlement"


def _effective(sub: Subscription | None, now: datetime) -> Entitlement:
    if sub is None:
        return Entitlement(PlanTier.free, SubscriptionStatus.active)
    end = sub.current_period_end
    running = sub.status in (SubscriptionStatus.active, SubscriptionStatus.canceled)
    if sub.plan_tier == PlanTier.vip and running and end is not None and now >= end:
        return Entitlement(PlanTier.free, SubscriptionStatus.expired)
    return Entitlement(sub.plan_tier, sub.status)


async def entitlement(db: AsyncSession, redis: Redis, user_id: uuid.UUID) -> Entitlement:
    """Effective plan and status (BR-015); every limit reads it. A paid period that ended counts as
    expired at once, before the daily job writes it."""
    key = entitlement_key(user_id)
    cached = await kv.get(redis, key)
    if cached is not None:
        plan, status = cached.split(":")
        return Entitlement(PlanTier(plan), SubscriptionStatus(status))
    now = utcnow()
    sub = await db.get(Subscription, user_id)
    value = _effective(sub, now)
    ttl = ENTITLEMENT_TTL
    # The cache never outlives the paid period, so VIP ends on time.
    if value == VIP_ACTIVE or value.status == SubscriptionStatus.canceled:
        end = sub.current_period_end if sub is not None else None
        if end is not None:
            ttl = max(min(ttl, end - now), timedelta(seconds=1))
    await kv.put(redis, key, f"{value.plan.value}:{value.status.value}", ttl)
    return value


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


async def _unfreeze(db: AsyncSession, frozen: dict[uuid.UUID, timedelta], now: datetime) -> None:
    """Paused subscriptions go back to active, and the paid period moves forward by the frozen time."""
    subs = await db.scalars(
        select(Subscription).where(
            Subscription.user_id.in_(frozen), Subscription.status == SubscriptionStatus.paused
        )
    )
    for sub in subs:
        sub.status = SubscriptionStatus.active
        if sub.current_period_end is not None:
            sub.current_period_end += frozen[sub.user_id]
        sub.updated_at = now


async def _end_pause(db: AsyncSession, pause: Pause, now: datetime) -> None:
    """Ends a locked pause without committing; an automatic resume counts from `max_resume_at`."""
    resumed_at = min(now, pause.max_resume_at)
    pause.resumed_at = resumed_at
    frozen = {pause.user_id: resumed_at - pause.paused_at}
    await srs.shift_due(db, frozen)
    await _unfreeze(db, frozen, now)


async def _finish(db: AsyncSession, redis: Redis, pause: Pause, now: datetime) -> None:
    await _end_pause(db, pause, now)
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


async def _can_pause(db: AsyncSession, plan: Entitlement, user_id: uuid.UUID, now: datetime) -> bool:
    # A canceled VIP runs to the end of its period but can't pause.
    if plan != VIP_ACTIVE:
        return False
    last_resume = await db.scalar(select(func.max(Pause.resumed_at)).where(Pause.user_id == user_id))
    return last_resume is None or now >= last_resume + PAUSE_COOLDOWN


async def _status_out(
    db: AsyncSession, redis: Redis, user: User, pause: Pause | None, now: datetime
) -> PauseStatusOut:
    current = await entitlement(db, redis, user.id)
    plan = current.plan.value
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
        and await _can_pause(db, current, user.id, now)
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
    return await _status_out(db, redis, user, await _current_pause(db, redis, user.id, now), now)


async def pause(db: AsyncSession, redis: Redis, user: User) -> PauseStatusOut:
    now = utcnow()
    if await _current_pause(db, redis, user.id, now) is not None:
        raise AppError(ErrorCode.ALREADY_PAUSED)
    sub = await db.get(Subscription, user.id)
    if sub is None or not await _can_pause(db, _effective(sub, now), user.id, now):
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
    sub.status = SubscriptionStatus.paused
    sub.updated_at = now
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise AppError(ErrorCode.ALREADY_PAUSED) from exc
    await kv.delete(redis, entitlement_key(user.id))
    return await _status_out(db, redis, user, record, now)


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
    return await _status_out(db, redis, user, None, now)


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


async def account_state(db: AsyncSession, redis: Redis, user: User) -> AccountState:
    """Plan and pause flag for the quota module, which gives a paused account 0 audio (BR-008)."""
    plan = (await entitlement(db, redis, user.id)).plan.value
    max_resume_at = await db.scalar(
        select(Pause.max_resume_at).where(Pause.user_id == user.id, Pause.resumed_at.is_(None))
    )
    return AccountState(plan=plan, paused=max_resume_at is not None and utcnow() < max_resume_at)


async def _locked_subscription(db: AsyncSession, user_id: uuid.UUID) -> Subscription | None:
    return await db.scalar(
        select(Subscription)
        .where(Subscription.user_id == user_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )


async def _changed(db: AsyncSession, redis: Redis, user_id: uuid.UUID) -> Entitlement:
    await db.commit()
    await kv.delete(redis, entitlement_key(user_id))
    return await entitlement(db, redis, user_id)


async def _refuse(db: AsyncSession) -> AppError:
    await db.rollback()
    return AppError(ErrorCode.PLAN_CHANGE_NOT_ALLOWED)


# Plan transitions (BR-012). The admin courtesy (step 3.4) uses `grant_courtesy` and `revoke`; the payment
# gateway will use the rest. Usage counters are keyed by day and never touched, so a change never resets a
# limit.
async def grant_vip(
    db: AsyncSession, redis: Redis, user_id: uuid.UUID, until: datetime | None
) -> Entitlement:
    """Free, canceled or expired becomes VIP until `until` (None: no end); an active VIP renews to it."""
    now = utcnow()
    if until is not None and until <= now:
        raise AppError(ErrorCode.PLAN_CHANGE_NOT_ALLOWED)
    sub = await _locked_subscription(db, user_id)
    if sub is None:
        sub = Subscription(user_id=user_id, created_at=now)
        db.add(sub)
    elif sub.status == SubscriptionStatus.paused:
        raise await _refuse(db)
    sub.plan_tier, sub.status = PlanTier.vip, SubscriptionStatus.active
    sub.current_period_end, sub.updated_at = until, now
    return await _changed(db, redis, user_id)


async def cancel(db: AsyncSession, redis: Redis, user_id: uuid.UUID) -> Entitlement:
    """An active VIP keeps VIP until the end of the paid period; without a period end it ends now."""
    now = utcnow()
    sub = await _locked_subscription(db, user_id)
    if sub is None or _effective(sub, now) != VIP_ACTIVE:
        raise await _refuse(db)
    if sub.current_period_end is None:
        sub.plan_tier, sub.status, sub.current_period_end = PlanTier.free, SubscriptionStatus.expired, now
    else:
        sub.status = SubscriptionStatus.canceled
    sub.updated_at = now
    return await _changed(db, redis, user_id)


async def revoke(db: AsyncSession, redis: Redis, user_id: uuid.UUID) -> Entitlement:
    """Refund, chargeback or overdue payment: VIP ends at once, and an open pause ends with it."""
    now = utcnow()
    sub = await _locked_subscription(db, user_id)
    if sub is None or sub.plan_tier != PlanTier.vip:
        raise await _refuse(db)
    open_pause = await _lock_open_pause(db, user_id)
    if open_pause is not None:
        await _end_pause(db, open_pause, now)
    sub.plan_tier, sub.status = PlanTier.free, SubscriptionStatus.expired
    sub.current_period_end, sub.updated_at = now, now
    return await _changed(db, redis, user_id)


async def grant_courtesy(
    db: AsyncSession, redis: Redis, user_id: uuid.UUID, days: int, before_commit: Callable[[datetime], None]
) -> datetime:
    """Admin courtesy: VIP for `days` more, counted from the end of a running VIP period so it never
    shortens one. A paused account or a VIP with no end date is refused. `before_commit` gets the new end
    so the caller's log row lands in the same transaction."""
    now = utcnow()
    sub = await _locked_subscription(db, user_id)
    effective = _effective(sub, now)
    running_end = sub.current_period_end if sub is not None and effective.plan == PlanTier.vip else now
    if effective.status == SubscriptionStatus.paused or running_end is None:
        raise await _refuse(db)
    until = running_end + timedelta(days=days)
    if sub is None:
        sub = Subscription(user_id=user_id, created_at=now)
        db.add(sub)
    sub.plan_tier, sub.status = PlanTier.vip, SubscriptionStatus.active
    sub.current_period_end, sub.updated_at = until, now
    before_commit(until)
    await _changed(db, redis, user_id)
    return until


class SubscriptionView(NamedTuple):
    plan: PlanTier
    status: SubscriptionStatus
    current_period_end: datetime | None


async def subscriptions(db: AsyncSession, user_ids: list[uuid.UUID]) -> dict[uuid.UUID, SubscriptionView]:
    """Effective plan, status and period end per user in one query, for the admin user list."""
    now = utcnow()
    rows = {}
    if user_ids:
        found = await db.scalars(select(Subscription).where(Subscription.user_id.in_(user_ids)))
        rows = {sub.user_id: sub for sub in found}
    views = {}
    for user_id in user_ids:
        sub = rows.get(user_id)
        plan, status = _effective(sub, now)
        end = sub.current_period_end if sub is not None and plan == PlanTier.vip else None
        views[user_id] = SubscriptionView(plan, status, end)
    return views


async def send_pause_notice(
    mailer: Mailer, email: str, time_zone: str, kind: NoticeKind, max_resume_at: datetime
) -> Delivery:
    when = max_resume_at.astimezone(ZoneInfo(time_zone)).strftime("%Y-%m-%d %H:%M")
    left = "7 days" if kind == "7d" else "24 hours"
    return await mailer.deliver(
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
        frozen = {r.user_id: r.max_resume_at - r.paused_at for r in rows}
        await srs.shift_due(db, frozen)
        await _unfreeze(db, frozen, now)
        await db.commit()
        await kv.delete(redis, *(entitlement_key(r.user_id) for r in rows))
        resumed += len(rows)


async def _expire(db: AsyncSession, redis: Redis, now: datetime) -> int:
    """VIP whose paid period ended (active or canceled, never paused) becomes Free (BR-012)."""
    ended = await db.scalars(
        update(Subscription)
        .where(
            Subscription.plan_tier == PlanTier.vip,
            Subscription.status.in_([SubscriptionStatus.active, SubscriptionStatus.canceled]),
            Subscription.current_period_end <= now,
        )
        .values(plan_tier=PlanTier.free, status=SubscriptionStatus.expired, updated_at=now)
        .returning(Subscription.user_id)
    )
    user_ids = list(ended)
    await db.commit()
    await kv.delete(redis, *(entitlement_key(user_id) for user_id in user_ids))
    return len(user_ids)


async def _send_notices(db: AsyncSession, mailer: Mailer, now: datetime) -> int:
    sent = failures = 0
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
        provider_down = False
        for row in rows:
            last_day = row.notice_24h_sent_at is None and row.max_resume_at <= now + NOTICE_24H
            kind: NoticeKind = "24h" if last_day else "7d"
            person = people.get(row.user_id)
            # Only a notice that went out is marked; a failed one is tried again by the next run. A problem
            # with one learner (no contact, address refused) is skipped without counting as a provider
            # failure, so it never holds back the notices of everyone after it.
            if person is None:
                logger.warning("pause notice skipped, no contact user_id=%s kind=%s", row.user_id, kind)
                continue
            delivery = await send_pause_notice(mailer, *person, kind, row.max_resume_at)
            if delivery == "refused":
                logger.warning("pause notice refused user_id=%s kind=%s", row.user_id, kind)
                continue
            if delivery == "failed":
                logger.warning("pause notice not sent user_id=%s kind=%s", row.user_id, kind)
                failures += 1
                # Each failed send can take the whole send deadline while this batch stays locked; after a
                # few in a row the provider is down, so the rest wait for the next run instead.
                if failures >= MAX_FAILED_NOTICES:
                    provider_down = True
                    break
                continue
            failures = 0
            if last_day:
                seven = row.notice_7d_sent_at or now
                marks.append({"id": row.id, "notice_7d_sent_at": seven, "notice_24h_sent_at": now})
            else:
                marks.append({"id": row.id, "notice_7d_sent_at": now})
        if marks:
            await db.execute(update(Pause), marks)
        await db.commit()
        sent += len(marks)
        if provider_down:
            logger.error("email provider failing; the remaining pause notices wait for the next run")
            return sent


async def run_daily(db: AsyncSession, redis: Redis, mailer: Mailer, now: datetime) -> None:
    """Daily job: resumes pauses past `max_resume_at` (BR-010), ends VIP periods that ran out (BR-012), then
    sends the 7-day and 24-hour pause notices."""
    resumed = await _auto_resume(db, redis, now)
    expired = await _expire(db, redis, now)
    notices = await _send_notices(db, mailer, now)
    logger.info("billing daily job resumed=%d expired=%d notices=%d", resumed, expired, notices)

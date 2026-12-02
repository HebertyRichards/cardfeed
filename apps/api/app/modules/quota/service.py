"""Dynamic audio quota (BR-008, ADR 0007): VIP 10 per local day, Free 10 per week from the sign-up weekday,
paused 0, then promotional credits.

Every unit taken increments both the day and the week counter, whatever the plan, so a plan change never
hands out a fresh quota (BR-012): a Free user who used 3 today and turns VIP has 7 left today, and a VIP who
used 10 this week and turns Free waits for the next weekly reset.
"""

import logging
import uuid
from datetime import date, datetime, time, timedelta
from typing import NamedTuple
from zoneinfo import ZoneInfo

from redis.asyncio import Redis
from redis.exceptions import RedisError
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import utcnow
from app.core.error_codes import ErrorCode
from app.core.errors import AppError
from app.modules.auth.service import User
from app.modules.billing import service as billing
from app.modules.quota.models import AudioSource, AudioUsage, QuotaAccount
from app.modules.quota.schemas import AudioQuotaOut

logger = logging.getLogger("cardfeed.quota")

AUDIO_LIMIT = {"vip": 10, "free": 10}  # VIP per day, Free per week

# KEYS[1] is the plan's counter, KEYS[2] the other one; both move together so a plan change carries usage.
_TAKE = """
local used = tonumber(redis.call('GET', KEYS[1]) or '0')
if used >= tonumber(ARGV[1]) then
  return -1
end
local n = redis.call('INCR', KEYS[1])
redis.call('EXPIREAT', KEYS[1], ARGV[2])
redis.call('INCR', KEYS[2])
redis.call('EXPIREAT', KEYS[2], ARGV[3])
return n
"""

_GIVE_BACK = """
for _, key in ipairs(KEYS) do
  if tonumber(redis.call('GET', key) or '0') > 0 then
    redis.call('DECR', key)
  end
end
return 1
"""


class Period(NamedTuple):
    key: str
    start: datetime
    resets_at: datetime


class Ticket(NamedTuple):
    """One unit taken: give it back with `give_back` when the audio could not be made."""

    usage_id: uuid.UUID
    user_id: uuid.UUID
    source: AudioSource
    redis_keys: tuple[str, ...]  # empty when it was counted on PostgreSQL or came from a promo credit


def _midnight(day: date, zone: ZoneInfo) -> datetime:
    return datetime.combine(day, time(0), zone)


def _periods(user: User, now: datetime) -> tuple[Period, Period]:
    """The local day and the Free week (from `free_reset_weekday`, 0 = Monday) that contain `now`."""
    zone = ZoneInfo(user.time_zone)
    today = now.astimezone(zone).date()
    week_start = today - timedelta(days=(today.weekday() - user.free_reset_weekday) % 7)
    day = Period(
        f"quota:audio:daily:{user.id}:{today.isoformat()}",
        _midnight(today, zone),
        _midnight(today + timedelta(days=1), zone),
    )
    week = Period(
        f"quota:audio:weekly:{user.id}:{week_start.isoformat()}",
        _midnight(week_start, zone),
        _midnight(week_start + timedelta(days=7), zone),
    )
    return day, week


async def _plan(db: AsyncSession, redis: Redis, user: User) -> tuple[str, int, bool]:
    state = await billing.account_state(db, redis, user)
    return state.plan, 0 if state.paused else AUDIO_LIMIT.get(state.plan, 0), state.paused


async def _lock_account(db: AsyncSession, user_id: uuid.UUID) -> QuotaAccount:
    for _ in range(2):
        account = await db.scalar(
            select(QuotaAccount).where(QuotaAccount.user_id == user_id).with_for_update()
        )
        if account is not None:
            return account
        db.add(QuotaAccount(user_id=user_id))
        try:
            await db.flush()
        except IntegrityError:
            await db.rollback()  # created by a concurrent request; lock that one
    raise AppError(ErrorCode.TEMPORARILY_UNAVAILABLE)


async def _used_in_db(db: AsyncSession, user_id: uuid.UUID, since: datetime) -> int:
    used = await db.scalar(
        select(func.count(AudioUsage.id)).where(
            AudioUsage.user_id == user_id,
            AudioUsage.source == AudioSource.quota,
            AudioUsage.created_at >= since,
        )
    )
    return used or 0


async def _spend_promo(db: AsyncSession, user_id: uuid.UUID, now: datetime) -> bool:
    spent = await db.scalar(
        update(QuotaAccount)
        .where(
            QuotaAccount.user_id == user_id,
            QuotaAccount.promo_audio_credits > 0,
            QuotaAccount.promo_expires_at > now,
        )
        .values(promo_audio_credits=QuotaAccount.promo_audio_credits - 1, updated_at=now)
        .returning(QuotaAccount.user_id)
    )
    return spent is not None


async def take(db: AsyncSession, redis: Redis, user: User, characters: int) -> Ticket:
    """Takes one dynamic audio unit or raises 429 AUDIO_QUOTA_REACHED. Counts in Redis with a Lua script;
    if Redis is down, counts the logged units on PostgreSQL under a per-user row lock; if both fail, 503."""
    plan, limit, paused = await _plan(db, redis, user)
    if paused:
        raise AppError(ErrorCode.ACCOUNT_PAUSED)  # frozen: not even promo credits (BR-010)
    now = utcnow()
    day, week = _periods(user, now)
    mine, other = (day, week) if plan == "vip" else (week, day)
    keys: tuple[str, ...] = ()
    try:
        result = await redis.eval(
            _TAKE,
            2,
            mine.key,
            other.key,
            limit,
            int(mine.resets_at.timestamp()),
            int(other.resets_at.timestamp()),
        )
        counted = int(result) != -1
        if counted:
            keys = (mine.key, other.key)
    except RedisError:
        logger.warning("audio quota counted on PostgreSQL: Redis is unavailable")
        await _lock_account(db, user.id)
        counted = await _used_in_db(db, user.id, mine.start) < limit
    try:
        source = AudioSource.quota
        if not counted:
            if not await _spend_promo(db, user.id, now):
                await db.rollback()
                raise AppError(ErrorCode.AUDIO_QUOTA_REACHED)
            source = AudioSource.promo
        usage = AudioUsage(
            id=uuid.uuid4(), user_id=user.id, source=source, plan=plan, characters=characters, created_at=now
        )
        db.add(usage)
        await db.commit()
    except SQLAlchemyError as exc:
        await db.rollback()
        await _redis_give_back(redis, keys)
        raise AppError(ErrorCode.TEMPORARILY_UNAVAILABLE) from exc
    return Ticket(usage.id, user.id, source, keys)


async def _redis_give_back(redis: Redis, keys: tuple[str, ...]) -> None:
    if not keys:
        return
    try:
        await redis.eval(_GIVE_BACK, len(keys), *keys)
    except RedisError:
        logger.warning("audio quota unit not given back: Redis is unavailable")


async def give_back(db: AsyncSession, redis: Redis, ticket: Ticket) -> None:
    """Returns a unit whose audio failed: the log row goes, and the counter or promo credit comes back."""
    await db.execute(delete(AudioUsage).where(AudioUsage.id == ticket.usage_id))
    if ticket.source == AudioSource.promo:
        await db.execute(
            update(QuotaAccount)
            .where(QuotaAccount.user_id == ticket.user_id)
            .values(promo_audio_credits=QuotaAccount.promo_audio_credits + 1)
        )
    await db.commit()
    await _redis_give_back(redis, ticket.redis_keys)


async def status(db: AsyncSession, redis: Redis, user: User) -> AudioQuotaOut:
    plan, limit, _ = await _plan(db, redis, user)
    now = utcnow()
    day, week = _periods(user, now)
    mine = day if plan == "vip" else week
    try:
        raw = await redis.get(mine.key)
        used = int(raw or 0)
    except RedisError:
        used = await _used_in_db(db, user.id, mine.start)
    account = await db.get(QuotaAccount, user.id)
    live = account is not None and account.promo_expires_at is not None and account.promo_expires_at > now
    return AudioQuotaOut(
        period="day" if plan == "vip" else "week",
        used=min(used, limit),
        limit=limit,
        resets_at=mine.resets_at,
        promo_credits=account.promo_audio_credits if live and account is not None else 0,
        promo_expires_at=account.promo_expires_at if live and account is not None else None,
    )


async def grant_promo(db: AsyncSession, user_id: uuid.UUID, credits: int, expires_at: datetime) -> None:
    """Adds promotional credits; credits that already expired are dropped first. The caller commits."""
    now = utcnow()
    account = await _lock_account(db, user_id)
    expired = account.promo_expires_at is None or account.promo_expires_at <= now
    account.promo_audio_credits = credits + (0 if expired else account.promo_audio_credits)
    account.promo_expires_at = (
        expires_at if expired else max(expires_at, account.promo_expires_at or expires_at)
    )
    account.updated_at = now

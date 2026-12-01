import uuid
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from redis.asyncio import Redis
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import utcnow
from app.core.error_codes import ErrorCode
from app.core.errors import AppError
from app.modules.curriculum import service as curriculum
from app.modules.srs.models import CardState, Progress
from app.modules.srs.schemas import ReviewOut, StudyCardOut, TodayOut

NEW_PER_DAY = 5
FIRST_LEVEL = curriculum.Level.A1
AGAIN_DELAY = timedelta(minutes=10)
MIN_EASE = 1.3
EASE_PENALTY = 0.2
REVIEWS_PAGE = 100


def _local_day(now: datetime, time_zone: str) -> date:
    return now.astimezone(ZoneInfo(time_zone)).date()


# A review is due from 00:00 of its local day, so it shows up all day instead of at the hour it was last seen.
def _local_midnight(day: date, time_zone: str) -> datetime:
    return datetime.combine(day, time.min, tzinfo=ZoneInfo(time_zone)).astimezone(UTC)


async def current_level(db: AsyncSession, user_id: uuid.UUID, language: str) -> str:
    level = await db.scalar(
        select(Progress.level).where(Progress.user_id == user_id, Progress.language == language)
    )
    if level is not None:
        return level
    db.add(Progress(user_id=user_id, language=language, level=FIRST_LEVEL))
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
    return FIRST_LEVEL.value


async def _release_new_cards(
    db: AsyncSession,
    redis: Redis,
    user_id: uuid.UUID,
    language: str,
    level: str,
    today: date,
    now: datetime,
) -> int:
    released_today = (
        await db.scalar(
            select(func.count()).where(CardState.user_id == user_id, CardState.released_on == today)
        )
        or 0
    )
    missing = NEW_PER_DAY - released_today
    if missing <= 0:
        return released_today
    seen = set(
        await db.scalars(
            select(CardState.card_id).where(
                CardState.user_id == user_id, CardState.language == language, CardState.level == level
            )
        )
    )
    cards = await curriculum.level_cards(db, redis, language, curriculum.Level(level))
    fresh = [card for card in cards if card.id not in seen][:missing]
    if not fresh:
        return released_today
    db.add_all(
        CardState(
            user_id=user_id, card_id=card.id, language=language, level=level, released_on=today, due_at=now
        )
        for card in fresh
    )
    try:
        await db.commit()
    except IntegrityError:
        # A concurrent request released the same cards first; the UNIQUE (user_id, card_id) keeps the limit.
        await db.rollback()
        return released_today
    return released_today + len(fresh)


async def today(
    db: AsyncSession, redis: Redis, user_id: uuid.UUID, time_zone: str, language: str
) -> TodayOut:
    await curriculum.require_target(db, language)
    now = utcnow()
    day = _local_day(now, time_zone)
    level = await current_level(db, user_id, language)
    released_today = await _release_new_cards(db, redis, user_id, language, level, day, now)

    due = (CardState.user_id == user_id, CardState.language == language, CardState.due_at <= now)
    new_ids = list(
        await db.scalars(
            select(CardState.card_id)
            .where(*due, CardState.last_reviewed_at.is_(None))
            .order_by(CardState.due_at, CardState.created_at)
        )
    )
    review_ids = list(
        await db.scalars(
            select(CardState.card_id)
            .where(*due, CardState.last_reviewed_at.is_not(None))
            .order_by(CardState.due_at)
            .limit(REVIEWS_PAGE)
        )
    )
    reviews_total = (
        await db.scalar(select(func.count()).where(*due, CardState.last_reviewed_at.is_not(None))) or 0
    )
    cards = {card.id: card for card in await curriculum.cards_by_ids(db, new_ids + review_ids)}

    def study(ids: list[uuid.UUID]) -> list[StudyCardOut]:
        return [
            StudyCardOut(
                card_id=c.id,
                level=c.level,
                front=c.front,
                back=c.back,
                example=c.example,
                example_back=c.example_back,
                usage_note=c.usage_note,
            )
            for i in ids
            if (c := cards.get(i)) is not None
        ]

    return TodayOut(
        date=day,
        level=level,
        new_limit=NEW_PER_DAY,
        released_today=released_today,
        new=study(new_ids),
        reviews=study(review_ids),
        reviews_total=reviews_total,
    )


def _schedule(
    state: CardState, good: bool, now: datetime, time_zone: str
) -> tuple[int, float, int, int, datetime]:
    """Binary SM-2 variant: returns interval_days, ease, reps, lapses and due_at."""
    if not good:
        ease = max(MIN_EASE, state.ease - EASE_PENALTY)
        lapses = state.lapses + (1 if state.reps > 0 else 0)
        return 0, ease, 0, lapses, now + AGAIN_DELAY
    if state.reps == 0:
        interval = 1
    elif state.reps == 1:
        interval = 3
    else:
        interval = max(state.interval_days + 1, round(state.interval_days * state.ease))
    due_at = _local_midnight(_local_day(now, time_zone) + timedelta(days=interval), time_zone)
    return interval, state.ease, state.reps + 1, state.lapses, due_at


async def review(
    db: AsyncSession, user_id: uuid.UUID, time_zone: str, card_id: uuid.UUID, good: bool
) -> ReviewOut:
    now = utcnow()
    state = await db.scalar(
        select(CardState).where(CardState.user_id == user_id, CardState.card_id == card_id)
    )
    if state is None:
        raise AppError(ErrorCode.NOT_FOUND)
    if state.due_at > now:
        raise AppError(ErrorCode.CARD_NOT_DUE)
    interval, ease, reps, lapses, due_at = _schedule(state, good, now, time_zone)
    # Conditional update: two answers sent at once for the same due card can't both move it forward.
    result = await db.execute(
        update(CardState)
        .where(CardState.id == state.id, CardState.reps == state.reps, CardState.due_at <= now)
        .values(
            interval_days=interval,
            ease=ease,
            reps=reps,
            lapses=lapses,
            due_at=due_at,
            last_reviewed_at=now,
        )
        .execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:  # type: ignore[attr-defined]
        await db.rollback()
        raise AppError(ErrorCode.CARD_NOT_DUE)
    await db.commit()
    return ReviewOut(card_id=card_id, due_at=due_at)


async def level_progress(
    db: AsyncSession, redis: Redis, user_id: uuid.UUID, language: str, level: str
) -> tuple[int, int]:
    """Cards in the level and how many of them the user has reviewed at least once (BR-004)."""
    total = len(await curriculum.level_cards(db, redis, language, curriculum.Level(level)))
    reviewed = (
        await db.scalar(
            select(func.count()).where(
                CardState.user_id == user_id,
                CardState.language == language,
                CardState.level == level,
                CardState.last_reviewed_at.is_not(None),
            )
        )
        or 0
    )
    return total, reviewed


async def promote(
    db: AsyncSession, user_id: uuid.UUID, language: str, from_level: str, to_level: str
) -> None:
    """Moves the level without committing, so the caller commits it with the passing exam (BR-005)."""
    result = await db.execute(
        update(Progress)
        .where(Progress.user_id == user_id, Progress.language == language, Progress.level == from_level)
        .values(level=to_level)
        .execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:  # type: ignore[attr-defined]
        raise AppError(ErrorCode.CONFLICT)


async def shift_due(db: AsyncSession, deltas: dict[uuid.UUID, timedelta]) -> None:
    """Pushes every card of each user forward by that user's delta, without committing (BR-010 resume)."""
    if not deltas:
        return
    rows = await db.execute(
        select(CardState.id, CardState.user_id, CardState.due_at).where(CardState.user_id.in_(deltas))
    )
    values = [{"id": id_, "due_at": due_at + deltas[user_id]} for id_, user_id, due_at in rows]
    if values:
        await db.execute(update(CardState), values)

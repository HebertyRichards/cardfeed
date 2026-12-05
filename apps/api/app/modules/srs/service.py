import logging
import uuid
from collections.abc import Sequence
from datetime import UTC, date, datetime, time, timedelta
from typing import Any, NamedTuple, cast
from zoneinfo import ZoneInfo

from redis.asyncio import Redis
from sqlalchemy import CursorResult, delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import begin_snapshot, utcnow
from app.core.error_codes import ErrorCode
from app.core.errors import AppError
from app.core.ratelimit import consume, refund, used
from app.modules.ai_audio.service import ChatModel, clean_word
from app.modules.curriculum import service as curriculum
from app.modules.decks import service as decks
from app.modules.srs.models import CardSource, CardState, DailyRelease, Progress
from app.modules.srs.schemas import ReviewOut, TodayOut
from app.modules.srs.schemas import StudyCardOut as StudyCardOut  # re-exported for feed

logger = logging.getLogger("cardfeed.srs")

NEW_PER_DAY = 5
DECK_NEW_PER_DAY = 2  # own deck cards among the 5 while the official level has cards left (BR-002)
FIRST_LEVEL = curriculum.Level.A1
AGAIN_DELAY = timedelta(minutes=10)
MIN_EASE = 1.3
EASE_PENALTY = 0.2
REVIEWS_PAGE = 100
WORDS_PER_DAY = {"free": 3, "vip": 20}
WORD_MAX_LENGTH = 40
WORDS_PAGE = 200


class Ref(NamedTuple):
    card_id: uuid.UUID
    source: CardSource
    level: str


def _local_day(now: datetime, time_zone: str) -> date:
    return now.astimezone(ZoneInfo(time_zone)).date()


# A review is due from 00:00 of its local day, so it shows up all day instead of at the hour it was last seen.
def _local_midnight(day: date, time_zone: str) -> datetime:
    return datetime.combine(day, time.min, tzinfo=ZoneInfo(time_zone)).astimezone(UTC)


def day_window(time_zone: str) -> tuple[date, datetime]:
    """The learner's local day and when the next one starts, for limits that reset at local midnight."""
    day = _local_day(utcnow(), time_zone)
    return day, _local_midnight(day + timedelta(days=1), time_zone)


async def levels_of(db: AsyncSession, user_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[tuple[str, str]]]:
    """Current (language, level) pairs per user in one query, for the admin user list."""
    found: dict[uuid.UUID, list[tuple[str, str]]] = {user_id: [] for user_id in user_ids}
    if not user_ids:
        return found
    rows = await db.execute(
        select(Progress.user_id, Progress.language, Progress.level)
        .where(Progress.user_id.in_(user_ids))
        .order_by(Progress.language)
    )
    for user_id, language, level in rows:
        found[user_id].append((language, level))
    return found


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


class Released(NamedTuple):
    total: int
    deck: int  # of the total, cards from the learner's own decks


async def _released_on(db: AsyncSession, user_id: uuid.UUID, day: date) -> Released:
    """The day's counter, created at 0 on first use; a concurrent insert of the same row is fine."""
    query = select(DailyRelease.released, DailyRelease.deck_released).where(
        DailyRelease.user_id == user_id, DailyRelease.day == day
    )
    found = (await db.execute(query)).first()
    if found is not None:
        return Released(*found)
    db.add(DailyRelease(user_id=user_id, day=day, released=0, deck_released=0))
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
    found = (await db.execute(query)).first()
    return Released(*found) if found is not None else Released(0, 0)


async def _take_slots(
    db: AsyncSession, user_id: uuid.UUID, day: date, seen: Released, official: int, deck: int
) -> bool:
    """Moves the counter from `seen` only if nobody moved it first. On PostgreSQL the UPDATE waits for a
    concurrent one to commit and then finds `seen` stale, so the limit holds without a lock held while the
    cards are chosen. Not committed: the cards are inserted in the same transaction."""
    result = cast(
        CursorResult[Any],
        await db.execute(
            update(DailyRelease)
            .where(
                DailyRelease.user_id == user_id,
                DailyRelease.day == day,
                DailyRelease.released == seen.total,
                DailyRelease.deck_released == seen.deck,
            )
            .values(released=seen.total + official + deck, deck_released=seen.deck + deck)
            .execution_options(synchronize_session=False)
        ),
    )
    return result.rowcount == 1


async def _release_new_cards(
    db: AsyncSession,
    redis: Redis,
    user_id: uuid.UUID,
    language: str,
    level: str,
    today: date,
    now: datetime,
) -> int:
    """Up to 5 new cards a day (BR-002): own deck cards take at most DECK_NEW_PER_DAY of them while the
    official level has cards left, and any slot the official level can't fill."""
    released = await _released_on(db, user_id, today)
    free = NEW_PER_DAY - released.total
    if free <= 0:
        return released.total
    rows = await db.execute(
        select(CardState.card_id, CardState.source, CardState.level).where(
            CardState.user_id == user_id, CardState.language == language
        )
    )
    official_seen: set[uuid.UUID] = set()
    own_seen: set[uuid.UUID] = set()
    for card_id, source, card_level in rows:
        if source == CardSource.personal:
            own_seen.add(card_id)
        elif card_level == level:
            official_seen.add(card_id)
    cards = await curriculum.level_cards(db, redis, language, curriculum.Level(level))
    official = [card.id for card in cards if card.id not in official_seen][:free]
    own = await decks.next_cards(db, user_id, language, own_seen, free)
    deck_slots = max(0, min(free, DECK_NEW_PER_DAY - released.deck)) if official else free
    own = own[:deck_slots]
    official = official[: free - len(own)]
    if len(own) + len(official) < free:  # the official level ran out: own decks fill the rest
        own = await decks.next_cards(db, user_id, language, own_seen, free - len(official))
    own = await decks.lock_cards(db, user_id, own)  # a card deleted meanwhile is left out
    if not own and not official:
        return released.total
    if not await _take_slots(db, user_id, today, released, len(official), len(own)):
        # Another request released cards first; this one shows what is there and the next call tops up.
        await db.rollback()
        return (await _released_on(db, user_id, today)).total
    picks = [(card_id, CardSource.official) for card_id in official]
    picks += [(card_id, CardSource.personal) for card_id in own]
    db.add_all(
        CardState(
            user_id=user_id,
            card_id=card_id,
            source=source,
            language=language,
            level=level,
            released_on=today,
            due_at=now,
        )
        for card_id, source in picks
    )
    try:
        await db.commit()
    except IntegrityError:
        # A card already released to this user; the rollback also gives the slots back.
        await db.rollback()
        return (await _released_on(db, user_id, today)).total
    return released.total + len(picks)


async def today(
    db: AsyncSession, redis: Redis, user_id: uuid.UUID, time_zone: str, language: str
) -> TodayOut:
    await curriculum.require_target(db, language)
    now = utcnow()
    day = _local_day(now, time_zone)
    level = await current_level(db, user_id, language)
    released_today = await _release_new_cards(db, redis, user_id, language, level, day, now)

    await begin_snapshot(db)
    due = (CardState.user_id == user_id, CardState.language == language, CardState.due_at <= now)
    ref = select(CardState.card_id, CardState.source, CardState.level)
    new_query = ref.where(*due, CardState.last_reviewed_at.is_(None)).order_by(
        CardState.due_at, CardState.created_at
    )
    review_query = (
        ref.where(*due, CardState.last_reviewed_at.is_not(None))
        .order_by(CardState.due_at)
        .limit(REVIEWS_PAGE)
    )
    new_refs = [Ref(*row) for row in await db.execute(new_query)]
    review_refs = [Ref(*row) for row in await db.execute(review_query)]
    reviews_total = (
        await db.scalar(select(func.count()).where(*due, CardState.last_reviewed_at.is_not(None))) or 0
    )
    next_review_at = await db.scalar(
        select(func.min(CardState.due_at)).where(
            CardState.user_id == user_id,
            CardState.language == language,
            CardState.due_at > now,
            CardState.last_reviewed_at.is_not(None),
        )
    )
    cards = await _study_cards(db, user_id, new_refs + review_refs)

    def study(refs: list[Ref]) -> list[StudyCardOut]:
        return [cards[ref.card_id] for ref in refs]

    return TodayOut(
        date=day,
        level=level,
        new_limit=NEW_PER_DAY,
        released_today=released_today,
        new=study(new_refs),
        reviews=study(review_refs),
        reviews_total=reviews_total,
        next_review_at=next_review_at,
    )


def _own_out(card: decks.DeckCard, level: str) -> StudyCardOut:
    return StudyCardOut(
        card_id=card.id,
        source="personal",
        level=level,
        front=card.front,
        back=card.back,
        example=card.example,
        example_back=card.example_back,
        usage_note=card.usage_note,
        register=card.register.value,
    )


async def _study_cards(
    db: AsyncSession, user_id: uuid.UUID, refs: Sequence[Ref]
) -> dict[uuid.UUID, StudyCardOut]:
    """The content of each card in the learner's study, looked up only where its `source` says, one query per
    source. Call it inside `begin_snapshot`: content is removed in the same transaction as its study state, so
    a card without content is a broken invariant and fails the request instead of vanishing from the list."""
    official = [ref.card_id for ref in refs if ref.source == CardSource.official]
    own = {ref.card_id: ref.level for ref in refs if ref.source == CardSource.personal}
    cards: dict[uuid.UUID, StudyCardOut] = {}
    if official:
        cards.update(_official_out(c) for c in await curriculum.cards_by_ids(db, official))
    if own:
        cards.update((c.id, _own_out(c, own[c.id])) for c in await decks.cards_by_ids(db, user_id, list(own)))
    missing = [ref.card_id for ref in refs if ref.card_id not in cards]
    if missing:
        logger.error("study cards without content: %s", [str(card_id) for card_id in missing])
        raise AppError(ErrorCode.INTERNAL_ERROR)
    return cards


def _official_out(c: curriculum.CardOut) -> tuple[uuid.UUID, StudyCardOut]:
    return c.id, StudyCardOut(
        card_id=c.id,
        source="official",
        level=c.level,
        front=c.front,
        back=c.back,
        example=c.example,
        example_back=c.example_back,
        usage_note=c.usage_note,
        audio_asset_id=c.audio_asset_id,
        example_audio_asset_id=c.example_audio_asset_id,
    )


async def study_card(
    db: AsyncSession, user_id: uuid.UUID, card_id: uuid.UUID
) -> tuple[str, StudyCardOut] | None:
    """A card in this learner's study (a released official card or an own deck card) and its language."""
    await begin_snapshot(db)
    found = (
        await db.execute(
            select(CardState.language, CardState.source, CardState.level).where(
                CardState.user_id == user_id, CardState.card_id == card_id
            )
        )
    ).first()
    if found is None:
        return None
    language, source, level = found
    return language, (await _study_cards(db, user_id, [Ref(card_id, source, level)]))[card_id]


def _words_key(user_id: uuid.UUID, day: date) -> str:
    return f"words:{user_id}:{day.isoformat()}"


async def words_usage(
    redis: Redis, user_id: uuid.UUID, plan: str, time_zone: str
) -> tuple[int, int, datetime]:
    day, resets_at = day_window(time_zone)
    return await used(redis, _words_key(user_id, day)), WORDS_PER_DAY.get(plan, 0), resets_at


async def add_word(
    db: AsyncSession,
    redis: Redis,
    chat: ChatModel,
    user_id: uuid.UUID,
    plan: str,
    time_zone: str,
    language: str,
    word: str,
) -> StudyCardOut:
    """Saves a word to the learner's saved-words deck: the AI drafts the card after the prompt guard; the
    card is due at once and doesn't use one of the day's 5 new cards. A failed draft gives the unit back
    (ADR 0008)."""
    await curriculum.require_target(db, language)
    word = clean_word(word, WORD_MAX_LENGTH)
    if await decks.word_exists(db, user_id, language, word):
        raise AppError(ErrorCode.WORD_EXISTS)
    now = utcnow()
    day = _local_day(now, time_zone)
    usage_key = _words_key(user_id, day)
    await consume(redis, usage_key, WORDS_PER_DAY.get(plan, 0), 2 * 86400, ErrorCode.AI_LIMIT_REACHED)
    draft = await decks.draft_word(db, chat, user_id, plan, language, word)
    if draft is None:
        await refund(redis, usage_key)
        raise AppError(ErrorCode.AI_UNAVAILABLE)
    level = await current_level(db, user_id, language)
    card = await decks.add_word_card(db, user_id, language, word, draft)
    db.add(
        CardState(
            user_id=user_id,
            card_id=card.id,
            source=CardSource.personal,
            language=language,
            level=level,
            released_on=day,
            due_at=now,
        )
    )
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        await refund(redis, usage_key)
        raise AppError(ErrorCode.WORD_EXISTS) from exc
    return _own_out(card, level)


async def words(db: AsyncSession, user_id: uuid.UUID, language: str) -> list[StudyCardOut]:
    await curriculum.require_target(db, language)
    await begin_snapshot(db)
    cards = await decks.words(db, user_id, language, WORDS_PAGE)
    rows = await db.execute(
        select(CardState.card_id, CardState.level).where(
            CardState.user_id == user_id, CardState.card_id.in_([c.id for c in cards])
        )
    )
    levels = {card_id: level for card_id, level in rows}
    if any(c.id not in levels for c in cards):
        logger.error("saved words without study state for user %s", user_id)
        raise AppError(ErrorCode.INTERNAL_ERROR)
    return [_own_out(c, levels[c.id]) for c in cards]


async def forget(db: AsyncSession, user_id: uuid.UUID, card_ids: list[uuid.UUID]) -> None:
    """Drops this learner's study state of own deck cards being deleted, without committing: the decks
    module deletes the content in the same transaction."""
    if card_ids:
        await db.execute(
            delete(CardState).where(
                CardState.user_id == user_id,
                CardState.source == CardSource.personal,
                CardState.card_id.in_(card_ids),
            )
        )


async def delete_word(db: AsyncSession, user_id: uuid.UUID, card_id: uuid.UUID) -> None:
    if not await decks.delete_word_card(db, user_id, card_id):
        raise AppError(ErrorCode.NOT_FOUND)
    await forget(db, user_id, [card_id])
    await db.commit()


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
                CardState.source == CardSource.official,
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

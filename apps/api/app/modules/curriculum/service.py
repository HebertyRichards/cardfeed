import logging
import uuid
from datetime import timedelta

from pydantic import TypeAdapter, ValidationError
from redis.asyncio import Redis
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.error_codes import ErrorCode
from app.core.errors import AppError
from app.core.redis import utils as kv
from app.modules.curriculum.models import Card
from app.modules.curriculum.models import Language as Language
from app.modules.curriculum.models import Level as Level
from app.modules.curriculum.schemas import CardIn, CardOut, CardPatchIn

logger = logging.getLogger("cardfeed.curriculum")

CACHE_TTL = timedelta(minutes=10)
_cards = TypeAdapter(list[CardOut])


def _cache_key(language: Language, level: Level) -> str:
    return f"curriculum:{language}:{level}"


# The cache only saves DB reads; when Redis is down, reads go to the DB instead of failing.
async def _cached(redis: Redis, key: str) -> list[CardOut] | None:
    try:
        raw = await kv.get(redis, key)
        return _cards.validate_json(raw) if raw else None
    except AppError, ValidationError:
        logger.warning("curriculum cache read failed", extra={"key": key})
        return None


async def _store(redis: Redis, key: str, cards: list[CardOut]) -> None:
    try:
        await kv.put(redis, key, _cards.dump_json(cards).decode(), CACHE_TTL)
    except AppError:
        logger.warning("curriculum cache write failed", extra={"key": key})


async def _invalidate(redis: Redis, language: Language, level: Level) -> None:
    try:
        await kv.delete(redis, _cache_key(language, level))
    except AppError:
        logger.warning("curriculum cache invalidation failed; stale for up to %s", CACHE_TTL)


async def level_cards(db: AsyncSession, redis: Redis, language: Language, level: Level) -> list[CardOut]:
    key = _cache_key(language, level)
    if (cards := await _cached(redis, key)) is not None:
        return cards
    rows = await db.scalars(
        select(Card).where(Card.language == language, Card.level == level).order_by(Card.position)
    )
    cards = [CardOut.model_validate(row) for row in rows]
    await _store(redis, key, cards)
    return cards


async def cards_by_ids(db: AsyncSession, card_ids: list[uuid.UUID]) -> list[CardOut]:
    rows = await db.scalars(select(Card).where(Card.id.in_(card_ids)).order_by(Card.level, Card.position))
    return [CardOut.model_validate(row) for row in rows]


async def _next_position(db: AsyncSession, language: Language, level: Level) -> int:
    last = await db.scalar(
        select(func.max(Card.position)).where(Card.language == language, Card.level == level)
    )
    return (last or 0) + 1


async def create_card(
    db: AsyncSession, redis: Redis, language: Language, level: Level, data: CardIn
) -> CardOut:
    card = Card(
        language=language,
        level=level,
        position=await _next_position(db, language, level),
        **data.model_dump(),
    )
    db.add(card)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise AppError(ErrorCode.CONFLICT) from exc
    await _invalidate(redis, language, level)
    return CardOut.model_validate(card)


async def update_card(db: AsyncSession, redis: Redis, card_id: uuid.UUID, data: CardPatchIn) -> CardOut:
    card = await db.get(Card, card_id)
    if card is None:
        raise AppError(ErrorCode.NOT_FOUND)
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(card, field, value)
    await db.commit()
    await _invalidate(redis, card.language, card.level)
    return CardOut.model_validate(card)


async def seed(db: AsyncSession, language: Language, level: Level, cards: list[CardIn]) -> int:
    """Inserts the cards whose position is still empty, so running it again adds nothing."""
    taken = set(await db.scalars(select(Card.position).where(Card.language == language, Card.level == level)))
    new = [
        Card(language=language, level=level, position=position, **data.model_dump())
        for position, data in enumerate(cards, start=1)
        if position not in taken
    ]
    db.add_all(new)
    await db.commit()
    return len(new)

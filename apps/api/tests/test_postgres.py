"""Checks only a real PostgreSQL can make; the rest of the suite runs on SQLite, where enums are plain text.

They run when `TEST_DATABASE_URL` points at a throwaway database already migrated with `alembic upgrade head`
(the CI does both) and are skipped otherwise.
"""

import asyncio
import os
import uuid
from collections.abc import Sequence
from typing import Any

import fakeredis
import pytest
from sqlalchemy import Enum, delete, func, select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

import app.main  # noqa: F401  (loads every module's models into the metadata)
from app.core.db import Base
from app.modules.ai_audio.chat import Completion
from app.modules.ai_audio.models import AIUsage
from app.modules.curriculum.models import Card, CardStatus, CardTranslation, Language, Level
from app.modules.decks import service as decks
from app.modules.decks.models import Deck, DeckCard, DeckKind
from app.modules.moderation.service import Outcome
from app.modules.srs import service as srs
from app.modules.srs.models import CardState, Progress

PG_URL = os.environ.get("TEST_DATABASE_URL", "")
pytestmark = pytest.mark.skipif(not PG_URL, reason="needs TEST_DATABASE_URL, a migrated throwaway PostgreSQL")


def _model_enums() -> dict[str, list[str]]:
    found: dict[str, list[str]] = {}
    for table in Base.metadata.tables.values():
        for column in table.columns:
            if isinstance(column.type, Enum) and column.type.name:
                found[column.type.name] = list(column.type.enums)
    return found


async def _database_enums() -> dict[str, list[str]]:
    engine = create_async_engine(PG_URL)
    try:
        async with engine.connect() as conn:
            rows = await conn.execute(
                text(
                    "SELECT t.typname, e.enumlabel FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid "
                    "ORDER BY t.typname, e.enumsortorder"
                )
            )
            found: dict[str, list[str]] = {}
            for name, label in rows:
                found.setdefault(name, []).append(label)
            return found
    finally:
        await engine.dispose()


def test_every_model_enum_matches_the_migrated_database() -> None:
    """A value added to a model enum without a generated migration fails here, not on the first insert in
    production."""
    database = asyncio.run(_database_enums())
    for name, values in _model_enums().items():
        assert database.get(name) == values, name


async def _seed_two_languages(maker: async_sessionmaker[AsyncSession], codes: list[str]) -> None:
    async with maker() as db:
        await db.merge(Language(code="pt-BR", name="Português", target=False, native=True))
        for code in codes:
            db.add(Language(code=code, name=code, target=True, native=False))
            await db.flush()
            for i in range(1, 7):
                card = Card(
                    language=code,
                    level=Level.A1,
                    position=i,
                    front=f"{code}-{i}",
                    status=CardStatus.published,
                )
                db.add(card)
                await db.flush()
                db.add(CardTranslation(card_id=card.id, native_language="pt-BR", back=f"b{i}"))
        await db.commit()


async def _drop_seed(maker: async_sessionmaker[AsyncSession], codes: list[str], user_id: uuid.UUID) -> None:
    async with maker() as db:
        await db.execute(delete(CardState).where(CardState.user_id == user_id))
        await db.execute(delete(Progress).where(Progress.user_id == user_id))
        cards = select(Card.id).where(Card.language.in_(codes))
        await db.execute(delete(CardTranslation).where(CardTranslation.card_id.in_(cards)))
        await db.execute(delete(Card).where(Card.language.in_(codes)))
        await db.execute(delete(Language).where(Language.code.in_(codes)))
        await db.commit()


async def _today_in_two_languages_at_once(monkeypatch: pytest.MonkeyPatch) -> int:
    # Both requests read the day's count before either one writes, the interleaving that used to release 10.
    barrier = asyncio.Barrier(2)
    level_cards = srs.curriculum.level_cards

    async def level_cards_after_both(*args: Any, **kwargs: Any) -> Any:
        cards = await level_cards(*args, **kwargs)
        await barrier.wait()
        return cards

    monkeypatch.setattr(srs.curriculum, "level_cards", level_cards_after_both)
    engine = create_async_engine(PG_URL)
    maker = async_sessionmaker(engine, expire_on_commit=False)
    redis = fakeredis.FakeAsyncRedis()
    suffix = uuid.uuid4().hex[:6]
    codes = [f"xa-{suffix}", f"xb-{suffix}"]
    user_id = uuid.uuid4()
    try:
        await _seed_two_languages(maker, codes)

        async def today(code: str) -> None:
            async with maker() as db:
                await srs.today(db, redis, user_id, "America/Sao_Paulo", code)

        await asyncio.gather(*(today(code) for code in codes))
        async with maker() as db:
            released = await db.scalar(
                select(func.count()).select_from(CardState).where(CardState.user_id == user_id)
            )
        return released or 0
    finally:
        await _drop_seed(maker, codes, user_id)
        await engine.dispose()


def test_two_languages_at_once_still_release_five_new_cards_a_day(monkeypatch: pytest.MonkeyPatch) -> None:
    """BR-002 is per user and day, not per language: two requests racing on different languages used to read
    0 each and release 10."""
    assert asyncio.run(_today_in_two_languages_at_once(monkeypatch)) == 5


class _AllowAll:
    async def check_all(self, texts: Sequence[str]) -> list[Outcome | None]:
        return [Outcome(True) for _ in texts]


class _Agree:
    async def reply(self, messages: Any, max_tokens: int = 512, tier: str = "main") -> Completion:
        return Completion('{"verdict": "ok", "register": "neutral"}', "fake", 1, 1, None)


async def _publish_on_postgres() -> tuple[str, int]:  # also writes the AI review fields
    engine = create_async_engine(PG_URL)
    maker = async_sessionmaker(engine, expire_on_commit=False)
    owner = uuid.uuid4()
    code = f"xd-{uuid.uuid4().hex[:6]}"
    try:
        async with maker() as db:
            db.add(Language(code=code, name=code, target=True, native=False))
            deck = Deck(id=uuid.uuid4(), owner_id=owner, language=code, kind=DeckKind.custom, title="Slang")
            db.add(deck)
            await db.flush()
            db.add(
                DeckCard(
                    deck_id=deck.id,
                    owner_id=owner,
                    language=code,
                    position=1,
                    front="gonna",
                    word_key="gonna",
                    back="vou",
                    example="I'm gonna go.",
                    example_back="Vou.",
                )
            )
            await db.commit()
            checks = decks.Checks(_AllowAll(), _Agree(), fakeredis.FakeAsyncRedis())  # type: ignore[arg-type]  # fakes stand in for the moderator and chat
            out = await decks.publish(db, checks, decks.Author(owner, "free", "UTC"), deck.id)
            return str(out.deck.public_state), out.listed
    finally:
        async with maker() as db:
            await db.execute(delete(AIUsage).where(AIUsage.user_id == owner))
            await db.execute(delete(DeckCard).where(DeckCard.owner_id == owner))
            await db.execute(delete(Deck).where(Deck.owner_id == owner))
            await db.execute(delete(Language).where(Language.code == code))
            await db.commit()
        await engine.dispose()


def test_publish_writes_enum_states_by_executemany_on_postgres(monkeypatch: pytest.MonkeyPatch) -> None:
    """The conditional executemany of moderation results binds enums and compares timestamptz values, which
    SQLite stores as text."""
    monkeypatch.setattr(decks, "SAMPLE_RATE", 0.0)
    assert asyncio.run(_publish_on_postgres()) == ("listed", 1)

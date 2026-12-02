import enum
import uuid
from datetime import datetime

from sqlalchemy import Boolean, Enum, ForeignKey, Index, Integer, String, UniqueConstraint, Uuid, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime, utcnow


class DeckKind(enum.StrEnum):
    words = "words"  # the learner's saved words, one deck per language, filled only by the AI (ADR 0008)
    custom = "custom"  # written card by card by the learner (BR-016)


class Register(enum.StrEnum):
    """Declared by the author; the AI review judges the card for it, not against the standard (BR-017)."""

    formal = "formal"
    neutral = "neutral"
    informal = "informal"
    slang = "slang"
    vulgar = "vulgar"


class Deck(Base):
    __tablename__ = "deck_decks"
    __table_args__ = (
        Index("ix_deck_decks_owner", "owner_id", "language"),
        # One saved-words deck per learner and language, even when two first words are saved at once.
        Index(
            "uq_deck_decks_words",
            "owner_id",
            "language",
            unique=True,
            postgresql_where=text("kind = 'words'"),
            sqlite_where=text("kind = 'words'"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    language: Mapped[str] = mapped_column(String(16))
    kind: Mapped[DeckKind] = mapped_column(
        Enum(DeckKind, name="deck_kind", values_callable=lambda e: [m.value for m in e])
    )
    title: Mapped[str] = mapped_column(String(80))
    description: Mapped[str | None] = mapped_column(String(300))
    active: Mapped[bool] = mapped_column(Boolean, default=True)  # its cards join the daily new cards
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)


class DeckCard(Base):
    __tablename__ = "deck_cards"
    __table_args__ = (
        UniqueConstraint("deck_id", "word_key"),
        Index("ix_deck_cards_deck_position", "deck_id", "position"),
        Index("ix_deck_cards_owner", "owner_id", "language"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    deck_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("deck_decks.id"))
    owner_id: Mapped[uuid.UUID] = mapped_column(Uuid)  # copied from the deck so every read filters by owner
    language: Mapped[str] = mapped_column(String(16))
    position: Mapped[int] = mapped_column(Integer)
    front: Mapped[str] = mapped_column(String(80))
    word_key: Mapped[str] = mapped_column(String(80))  # casefolded front, for the duplicate check
    back: Mapped[str] = mapped_column(String(200))
    example: Mapped[str] = mapped_column(String(500))
    example_back: Mapped[str] = mapped_column(String(500))
    usage_note: Mapped[str | None] = mapped_column(String(300))
    register: Mapped[Register] = mapped_column(
        Enum(Register, name="deck_register", values_callable=lambda e: [m.value for m in e]),
        default=Register.neutral,
    )
    variety: Mapped[str | None] = mapped_column(String(16))  # e.g. en-US, en-GB
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)

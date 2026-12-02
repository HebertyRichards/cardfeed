import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime, utcnow


class Level(enum.StrEnum):
    A1 = "A1"
    A2 = "A2"
    B1 = "B1"
    B2 = "B2"
    C1 = "C1"
    C2 = "C2"


class CardStatus(enum.StrEnum):
    pending = "pending"  # imported word, no content yet
    draft = "draft"  # content drafted, waiting for an admin
    published = "published"
    dropped = "dropped"  # kept so a later import skips the word, never shown to learners


class CardFlag(enum.StrEnum):
    """Why a card needs a human look; bulk publishing skips flagged cards (ADR 0008)."""

    check = "check"  # failed a server check
    ai_review = "ai_review"  # the reviewing model objected or gave no verdict
    inflected = "inflected"  # an inflected form of another headword
    sample = "sample"  # random share of clean drafts kept for a human look
    reported = "reported"  # a learner reported the published card


class Language(Base):
    """A BCP 47 code a learner can study (`target`) or read translations in (`native`)."""

    __tablename__ = "curriculum_languages"

    code: Mapped[str] = mapped_column(String(16), primary_key=True)
    name: Mapped[str] = mapped_column(String(64))
    target: Mapped[bool] = mapped_column(Boolean, default=False)
    native: Mapped[bool] = mapped_column(Boolean, default=False)


class LevelBand(Base):
    """Highest frequency rank that still belongs to a level; an approximation of CEFR (ADR 0008)."""

    __tablename__ = "curriculum_level_bands"

    language: Mapped[str] = mapped_column(ForeignKey("curriculum_languages.code"), primary_key=True)
    level: Mapped[Level] = mapped_column(
        Enum(Level, name="cefr_level", values_callable=lambda e: [m.value for m in e]), primary_key=True
    )
    max_rank: Mapped[int] = mapped_column(Integer)


class WordSource(Base):
    __tablename__ = "curriculum_word_sources"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    language: Mapped[str] = mapped_column(ForeignKey("curriculum_languages.code"))
    name: Mapped[str] = mapped_column(String(200))
    license: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Card(Base):
    __tablename__ = "curriculum_cards"
    __table_args__ = (
        UniqueConstraint("language", "level", "position"),
        UniqueConstraint("language", "front"),
        Index("ix_curriculum_cards_status", "language", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    language: Mapped[str] = mapped_column(ForeignKey("curriculum_languages.code"))
    level: Mapped[Level] = mapped_column(
        Enum(Level, name="cefr_level", values_callable=lambda e: [m.value for m in e])
    )
    position: Mapped[int] = mapped_column(Integer)
    front: Mapped[str] = mapped_column(String(200))
    part_of_speech: Mapped[str | None] = mapped_column(String(32))
    example: Mapped[str | None] = mapped_column(String(500))
    # Catalog audio of the word and of the example (BR-007); ids from ai_audio, no FK across modules.
    audio_asset_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    example_audio_asset_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    status: Mapped[CardStatus] = mapped_column(
        Enum(CardStatus, name="card_status", values_callable=lambda e: [m.value for m in e]),
        default=CardStatus.draft,
    )
    flag: Mapped[CardFlag | None] = mapped_column(
        Enum(CardFlag, name="card_flag", values_callable=lambda e: [m.value for m in e])
    )
    flag_note: Mapped[str | None] = mapped_column(String(300))
    rank: Mapped[int | None] = mapped_column(Integer)
    source_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("curriculum_word_sources.id"))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)


class CardTranslation(Base):
    __tablename__ = "curriculum_card_translations"

    card_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("curriculum_cards.id"), primary_key=True)
    native_language: Mapped[str] = mapped_column(ForeignKey("curriculum_languages.code"), primary_key=True)
    back: Mapped[str] = mapped_column(String(200))
    example_back: Mapped[str | None] = mapped_column(String(500))
    usage_note: Mapped[str | None] = mapped_column(String(300))

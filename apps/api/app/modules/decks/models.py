import enum
import uuid
from datetime import datetime

from sqlalchemy import Boolean, Enum, ForeignKey, Index, Integer, String, UniqueConstraint, Uuid, false, text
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


class Verdict(enum.StrEnum):
    """The AI review of a card against its declared register (BR-017)."""

    ok = "ok"
    likely_error = "likely_error"
    unsure = "unsure"


class Visibility(enum.StrEnum):
    private = "private"  # owner only (BR-016)
    public = "public"  # everyone, text by text once checked (BR-018)


class PublicState(enum.StrEnum):
    """Where a public deck's text stands; anything but `listed` is hidden from other learners."""

    pending = "pending"  # waiting on moderation or the AI review, or they failed (fail closed)
    listed = "listed"
    flagged = "flagged"  # the AI review or the sample sent it to an admin (BR-017)
    blocked = "blocked"  # moderation or an admin blocked it; the author may appeal once


def _public_state() -> Mapped[PublicState | None]:
    return mapped_column(
        Enum(PublicState, name="deck_public_state", values_callable=lambda e: [m.value for m in e])
    )


class Deck(Base):
    __tablename__ = "deck_decks"
    __table_args__ = (
        Index("ix_deck_decks_owner", "owner_id", "language"),
        Index("ix_deck_decks_public", "language", "visibility", "public_state"),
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
    visibility: Mapped[Visibility] = mapped_column(
        Enum(Visibility, name="deck_visibility", values_callable=lambda e: [m.value for m in e]),
        default=Visibility.private,
        server_default=Visibility.private.value,
    )
    public_state: Mapped[PublicState | None] = _public_state()  # of the title and description
    block_category: Mapped[str | None] = mapped_column(String(32))
    appealed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    decided_at: Mapped[datetime | None] = mapped_column(UTCDateTime)  # an admin ruled on this text
    source_deck_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)  # the public deck it was copied from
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
    public_state: Mapped[PublicState | None] = _public_state()  # None while the deck is private
    block_category: Mapped[str | None] = mapped_column(String(32))
    appealed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    decided_at: Mapped[datetime | None] = mapped_column(UTCDateTime)  # an admin ruled on this text
    # Last AI review (BR-017): advice on a private deck, the gate of a public card; untrusted text.
    review_verdict: Mapped[Verdict | None] = mapped_column(
        Enum(Verdict, name="deck_verdict", values_callable=lambda e: [m.value for m in e])
    )
    review_register: Mapped[Register | None] = mapped_column(
        Enum(Register, name="deck_register", values_callable=lambda e: [m.value for m in e])
    )
    review_suggestion: Mapped[str | None] = mapped_column(String(300))
    review_reason: Mapped[str | None] = mapped_column(String(300))
    review_disputed: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    flag_reason: Mapped[str | None] = mapped_column(String(16))  # `review` or `sample`, for the admin queue
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)

import uuid
from datetime import date, datetime

from sqlalchemy import Date, Float, Index, Integer, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime, utcnow

START_EASE = 2.5


class Progress(Base):
    """The learner's current level per language; only the exams module promotes it (BR-005)."""

    __tablename__ = "srs_progress"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    language: Mapped[str] = mapped_column(String(16), primary_key=True)
    level: Mapped[str] = mapped_column(String(2))
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)


class CardState(Base):
    __tablename__ = "srs_card_states"
    __table_args__ = (
        UniqueConstraint("user_id", "card_id"),
        Index("ix_srs_card_states_user_due", "user_id", "due_at"),
        Index("ix_srs_card_states_user_released", "user_id", "released_on"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    card_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    language: Mapped[str] = mapped_column(String(16))
    level: Mapped[str] = mapped_column(String(2))
    released_on: Mapped[date] = mapped_column(Date)  # calendar day in the profile time zone (BR-002)
    due_at: Mapped[datetime] = mapped_column(UTCDateTime)
    interval_days: Mapped[int] = mapped_column(Integer, default=0)
    ease: Mapped[float] = mapped_column(Float, default=START_EASE)
    reps: Mapped[int] = mapped_column(Integer, default=0)
    lapses: Mapped[int] = mapped_column(Integer, default=0)
    last_reviewed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

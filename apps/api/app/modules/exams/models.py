import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import JSON, Boolean, Float, Index, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime, utcnow


class Attempt(Base):
    """One run of a level exam; `questions` holds the snapshot and its answer key, never sent out."""

    __tablename__ = "exam_attempts"
    __table_args__ = (Index("ix_exam_attempts_user_level", "user_id", "language", "level", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    language: Mapped[str] = mapped_column(String(16))
    level: Mapped[str] = mapped_column(String(2))
    questions: Mapped[list[dict[str, Any]]] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)


class Submission(Base):
    __tablename__ = "exam_submissions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    # UNIQUE: one submission per attempt, even with two requests at once (BR-005).
    exam_attempt_id: Mapped[uuid.UUID] = mapped_column(Uuid, unique=True)
    answers: Mapped[dict[str, int]] = mapped_column(JSON)
    score_percent: Mapped[float] = mapped_column(Float)
    passed: Mapped[bool] = mapped_column(Boolean)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

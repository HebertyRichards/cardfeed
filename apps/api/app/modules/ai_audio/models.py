import enum
import uuid
from datetime import datetime

from sqlalchemy import BigInteger, Enum, Index, Integer, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime, utcnow


class AudioAsset(Base):
    """An audio file in the bucket. Catalog audio has no owner and is shared (BR-007); dynamic audio
    belongs to one user. Clients only ever send this id, never a URL."""

    __tablename__ = "audio_assets"
    __table_args__ = (
        Index("ix_audio_assets_owner", "owner_id"),
        UniqueConstraint("source", name="uq_audio_assets_source"),  # named: it is added to an existing table
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    storage_key: Mapped[str] = mapped_column(String(200), unique=True)
    # What the audio speaks ("card:{id}:word", "tutor:{message id}"), so it is generated and charged once.
    source: Mapped[str | None] = mapped_column(String(80))
    content_type: Mapped[str] = mapped_column(String(64))
    size_bytes: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class AIFeature(enum.StrEnum):
    tutor = "tutor"
    word = "word"
    speech = "speech"  # the short spoken version of a tutor answer (ADR 0003)
    deck_review = "deck_review"  # AI review of a user deck card (BR-017)


class AIUsage(Base):
    """One billed AI call made for a learner: tokens and cost, never the text (step 3.4)."""

    __tablename__ = "ai_usage_logs"
    __table_args__ = (
        Index("ix_ai_usage_logs_created_at", "created_at"),
        Index("ix_ai_usage_logs_user_created_at", "user_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    feature: Mapped[AIFeature] = mapped_column(Enum(AIFeature, name="ai_feature"))
    plan: Mapped[str] = mapped_column(String(8))  # the plan when the call was made
    model: Mapped[str] = mapped_column(String(100))
    input_tokens: Mapped[int] = mapped_column(Integer)
    output_tokens: Mapped[int] = mapped_column(Integer)
    cost_micro_usd: Mapped[int | None] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

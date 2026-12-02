import enum
import uuid
from datetime import datetime

from sqlalchemy import Enum, Index, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime, utcnow


class AudioSource(enum.StrEnum):
    quota = "quota"  # the plan's daily (VIP) or weekly (Free) quota
    promo = "promo"  # a promotional credit, spent only once the quota is used up


class AudioUsage(Base):
    """One dynamic audio generation (BR-008). Written when the unit is taken and removed if generation
    fails, so it is both the audit trail and the count when Redis is down (ADR 0007)."""

    __tablename__ = "audio_usage_logs"
    __table_args__ = (Index("ix_audio_usage_logs_user_created_at", "user_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    source: Mapped[AudioSource] = mapped_column(Enum(AudioSource, name="audio_source"))
    plan: Mapped[str] = mapped_column(String(8))
    characters: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class QuotaAccount(Base):
    """Promotional audio credits, apart from the base quota (BR-008). The row is also the per-user lock
    for counting on PostgreSQL when Redis is down."""

    __tablename__ = "quota_accounts"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    promo_audio_credits: Mapped[int] = mapped_column(Integer, default=0)
    promo_expires_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

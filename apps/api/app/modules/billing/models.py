import enum
import uuid
from datetime import datetime

from sqlalchemy import Enum, Index, Uuid, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime, utcnow

_OPEN = text("resumed_at IS NULL")


class PlanTier(enum.StrEnum):
    free = "free"
    vip = "vip"


class SubscriptionStatus(enum.StrEnum):
    active = "active"
    paused = "paused"
    canceled = "canceled"
    expired = "expired"


class Subscription(Base):
    """A user's plan (BR-015). No row means Free and active; only `billing` writes it."""

    __tablename__ = "billing_subscriptions"
    __table_args__ = (Index("ix_billing_subscriptions_period_end", "current_period_end"),)

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    plan_tier: Mapped[PlanTier] = mapped_column(
        Enum(PlanTier, name="plan_tier", values_callable=lambda e: [m.value for m in e])
    )
    status: Mapped[SubscriptionStatus] = mapped_column(
        Enum(SubscriptionStatus, name="subscription_status", values_callable=lambda e: [m.value for m in e])
    )
    current_period_end: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Pause(Base):
    """One pause of a VIP account (BR-010); the open one has no `resumed_at`."""

    __tablename__ = "billing_pauses"
    __table_args__ = (
        # At most one open pause per user, even with two requests at once.
        Index(
            "uq_billing_pauses_user_open",
            "user_id",
            unique=True,
            postgresql_where=_OPEN,
            sqlite_where=_OPEN,
        ),
        Index("ix_billing_pauses_user_resumed", "user_id", "resumed_at"),
        Index("ix_billing_pauses_max_resume_at", "max_resume_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    paused_at: Mapped[datetime] = mapped_column(UTCDateTime)
    pause_terms_accepted_at: Mapped[datetime] = mapped_column(UTCDateTime)
    min_resume_at: Mapped[datetime] = mapped_column(UTCDateTime)
    max_resume_at: Mapped[datetime] = mapped_column(UTCDateTime)
    resumed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    notice_7d_sent_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    notice_24h_sent_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

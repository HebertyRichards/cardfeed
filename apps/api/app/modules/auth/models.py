import enum
import uuid
from datetime import datetime

from sqlalchemy import Enum, SmallInteger, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime, utcnow


class Role(enum.StrEnum):
    user = "user"
    admin = "admin"


class Plan(enum.StrEnum):
    """BR-008. Set only by billing on the server."""

    free = "free"
    vip = "vip"


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(254))
    canonical_email: Mapped[str] = mapped_column(String(254), unique=True)  # BR-013
    password_hash: Mapped[str | None] = mapped_column(String(255))
    google_sub: Mapped[str | None] = mapped_column(String(255), unique=True)  # ADR 0005
    email_verified_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    role: Mapped[Role] = mapped_column(
        Enum(Role, name="user_role", values_callable=lambda e: [m.value for m in e]), default=Role.user
    )
    plan: Mapped[Plan] = mapped_column(
        Enum(Plan, name="user_plan", values_callable=lambda e: [m.value for m in e]), default=Plan.free
    )
    time_zone: Mapped[str] = mapped_column(String(64))  # BR-009
    time_zone_changed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    free_reset_weekday: Mapped[int] = mapped_column(SmallInteger)  # BR-008, 0 = Monday
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

    @property
    def email_verified(self) -> bool:
        return self.email_verified_at is not None

import enum
import uuid
from datetime import datetime

from sqlalchemy import Enum, Index, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime, utcnow


class ActionKind(enum.StrEnum):
    courtesy_granted = "courtesy_granted"
    courtesy_ended = "courtesy_ended"
    promo_granted = "promo_granted"
    changelog_created = "changelog_created"
    changelog_edited = "changelog_edited"
    changelog_published = "changelog_published"
    changelog_deleted = "changelog_deleted"
    deck_card_listed = "deck_card_listed"
    deck_card_blocked = "deck_card_blocked"
    deck_listed = "deck_listed"
    deck_blocked = "deck_blocked"


class AdminAction(Base):
    """Every admin change to a user or to the changelog, written in the same transaction as the change."""

    __tablename__ = "admin_actions"
    __table_args__ = (Index("ix_admin_actions_created_at", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    admin_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    action: Mapped[ActionKind] = mapped_column(Enum(ActionKind, name="admin_action_kind"))
    target_user_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    target_entry_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    target_content_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)  # a user deck or deck card
    reason: Mapped[str | None] = mapped_column(String(500))
    until: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class ChangelogEntry(Base):
    """A "what's new" note written by an admin; learners see it only once published."""

    __tablename__ = "changelog_entries"
    __table_args__ = (Index("ix_changelog_entries_published_at", "published_at"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(String(120))
    body: Mapped[str] = mapped_column(String(2000))
    published_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

import enum
import uuid
from datetime import datetime

from sqlalchemy import Enum, Index, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime, utcnow


class Author(enum.StrEnum):
    learner = "learner"
    tutor = "tutor"


class TutorMessage(Base):
    """One message of a learner's private thread with the AI tutor about one card."""

    __tablename__ = "feed_tutor_messages"
    __table_args__ = (Index("ix_feed_tutor_messages_thread", "user_id", "card_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    card_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    author: Mapped[Author] = mapped_column(
        Enum(Author, name="feed_message_author", values_callable=lambda e: [m.value for m in e])
    )
    text: Mapped[str] = mapped_column(String(2000))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

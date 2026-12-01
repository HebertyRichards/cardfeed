import enum
import uuid
from datetime import datetime

from sqlalchemy import Enum, Integer, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime, utcnow


class Language(enum.StrEnum):
    en_us = "en-US"


class Level(enum.StrEnum):
    A1 = "A1"
    A2 = "A2"
    B1 = "B1"
    B2 = "B2"
    C1 = "C1"
    C2 = "C2"


class Card(Base):
    __tablename__ = "curriculum_cards"
    __table_args__ = (UniqueConstraint("language", "level", "position"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    language: Mapped[Language] = mapped_column(
        Enum(Language, name="language_code", values_callable=lambda e: [m.value for m in e])
    )
    level: Mapped[Level] = mapped_column(
        Enum(Level, name="cefr_level", values_callable=lambda e: [m.value for m in e])
    )
    position: Mapped[int] = mapped_column(Integer)
    front: Mapped[str] = mapped_column(String(200))
    back: Mapped[str] = mapped_column(String(200))
    example: Mapped[str] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)

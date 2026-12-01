import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class StudyCardOut(BaseModel):
    card_id: uuid.UUID
    source: Literal["official", "personal"]
    level: str
    front: str
    back: str
    example: str
    example_back: str
    usage_note: str | None
    audio_asset_id: uuid.UUID | None = None
    example_audio_asset_id: uuid.UUID | None = None


class TodayOut(BaseModel):
    date: date
    level: str
    new_limit: int
    released_today: int
    new: list[StudyCardOut]
    reviews: list[StudyCardOut]
    reviews_total: int


class ReviewIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    grade: Literal["again", "good"]


class ReviewOut(BaseModel):
    card_id: uuid.UUID
    due_at: datetime


class WordIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    word: str = Field(min_length=1, max_length=40)


class WordsOut(BaseModel):
    words: list[StudyCardOut]


class WordDraft(BaseModel):
    """AI output for a personal word; untrusted until checked."""

    translation: str = Field(min_length=1, max_length=200)
    example: str = Field(min_length=1, max_length=500)
    example_translation: str = Field(min_length=1, max_length=500)
    usage_note: str | None = Field(default=None, max_length=300)

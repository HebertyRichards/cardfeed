import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


class StudyCardOut(BaseModel):
    card_id: uuid.UUID
    level: str
    front: str
    back: str
    example: str
    example_back: str
    usage_note: str | None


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

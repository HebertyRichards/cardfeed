import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class MessageIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=500)


class MessageOut(BaseModel):
    id: uuid.UUID
    role: Literal["learner", "tutor"]
    text: str
    created_at: datetime


class ThreadOut(BaseModel):
    messages: list[MessageOut]


class ExchangeOut(BaseModel):
    question: MessageOut
    reply: MessageOut


class UsageOut(BaseModel):
    used: int
    limit: int
    resets_at: datetime


class UsagesOut(BaseModel):
    chat: UsageOut
    words: UsageOut

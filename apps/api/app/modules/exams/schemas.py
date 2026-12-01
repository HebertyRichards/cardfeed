import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

QuestionKind = Literal["meaning", "reverse", "cloze"]


class StatusOut(BaseModel):
    level: str
    next_level: str | None
    unlocked: bool
    cards_total: int
    cards_reviewed: int
    retry_at: datetime | None
    open_attempt_id: uuid.UUID | None


class QuestionOut(BaseModel):
    question_id: int
    kind: QuestionKind
    prompt: str
    options: list[str]


class AttemptOut(BaseModel):
    exam_attempt_id: uuid.UUID
    level: str
    expires_at: datetime
    questions: list[QuestionOut]


class AnswerIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question_id: int = Field(ge=0, le=99)
    option: int = Field(ge=0, le=9)


class SubmitIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answers: list[AnswerIn] = Field(max_length=100)

    @field_validator("answers")
    @classmethod
    def one_answer_per_question(cls, answers: list[AnswerIn]) -> list[AnswerIn]:
        if len({a.question_id for a in answers}) != len(answers):
            raise ValueError("one answer per question")
        return answers


class ReviewCardOut(BaseModel):
    card_id: uuid.UUID
    front: str


class ResultOut(BaseModel):
    score_percent: float
    passed: bool
    level: str
    cards_to_review: list[ReviewCardOut]
    retry_at: datetime | None

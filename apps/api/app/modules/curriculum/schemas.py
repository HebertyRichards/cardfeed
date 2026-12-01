import uuid

from pydantic import BaseModel, ConfigDict, Field

from app.modules.curriculum.models import Language, Level


class CardIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    front: str = Field(min_length=1, max_length=200)
    back: str = Field(min_length=1, max_length=200)
    example: str = Field(min_length=1, max_length=500)


class CardPatchIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    front: str | None = Field(default=None, min_length=1, max_length=200)
    back: str | None = Field(default=None, min_length=1, max_length=200)
    example: str | None = Field(default=None, min_length=1, max_length=500)


class CardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    language: Language
    level: Level
    position: int
    front: str
    back: str
    example: str

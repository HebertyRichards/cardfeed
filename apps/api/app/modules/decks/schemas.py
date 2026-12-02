import uuid
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.modules.decks.models import DeckKind, Register

Variety = Annotated[str, StringConstraints(pattern=r"^[a-z]{2,3}-[A-Z]{2}$")]


class DeckIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=300)


class DeckPatchIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str | None = Field(default=None, min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=300)
    active: bool | None = None

    @field_validator("title", "active")
    @classmethod
    def reject_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("can't be null")
        return value


class DeckOut(BaseModel):
    deck_id: uuid.UUID
    language: str
    kind: DeckKind
    title: str
    description: str | None
    active: bool
    card_count: int
    created_at: datetime


class DecksOut(BaseModel):
    decks: list[DeckOut]


class CardIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    front: str = Field(min_length=1, max_length=80)
    back: str = Field(min_length=1, max_length=200)
    example: str = Field(min_length=1, max_length=500)
    example_back: str = Field(min_length=1, max_length=500)
    usage_note: str | None = Field(default=None, max_length=300)
    register: Register = Register.neutral
    variety: Variety | None = None


class CardPatchIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    front: str | None = Field(default=None, min_length=1, max_length=80)
    back: str | None = Field(default=None, min_length=1, max_length=200)
    example: str | None = Field(default=None, min_length=1, max_length=500)
    example_back: str | None = Field(default=None, min_length=1, max_length=500)
    usage_note: str | None = Field(default=None, max_length=300)
    register: Register | None = None
    variety: Variety | None = None

    @field_validator("front", "back", "example", "example_back", "register")
    @classmethod
    def reject_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("can't be null")
        return value


class DeckCardOut(BaseModel):
    card_id: uuid.UUID
    deck_id: uuid.UUID
    position: int
    front: str
    back: str
    example: str
    example_back: str
    usage_note: str | None
    register: Register = Field()
    variety: str | None


class DeckCardsOut(BaseModel):
    cards: list[DeckCardOut]


class WordDraft(BaseModel):
    """AI output for a saved word; untrusted until checked."""

    translation: str = Field(min_length=1, max_length=200)
    example: str = Field(min_length=1, max_length=500)
    example_translation: str = Field(min_length=1, max_length=500)
    usage_note: str | None = Field(default=None, max_length=300)

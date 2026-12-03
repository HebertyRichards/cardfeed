import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

from app.modules.decks.models import DeckKind, PublicState, Register, Verdict, Visibility
from app.modules.moderation.service import Category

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
    visibility: Visibility
    public_state: PublicState | None  # of the title and description
    block_category: str | None  # shown when blocked; never a score (BR-018)
    appealed: bool


class DecksOut(BaseModel):
    decks: list[DeckOut]


class CardIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    front: str = Field(min_length=1, max_length=80)
    back: str = Field(min_length=1, max_length=200)
    example: str = Field(min_length=1, max_length=500)
    example_back: str = Field(min_length=1, max_length=500)
    usage_note: str | None = Field(default=None, max_length=300)
    # Field() keeps it required: a bare annotation would take BaseModel.register (the ABC method) as default.
    register: Register = Field()
    variety: Variety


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
    public_state: PublicState | None = None
    block_category: str | None = None
    appealed: bool = False
    review_verdict: Verdict | None = None  # AI advice (BR-017); plain, untrusted text below
    review_register: Register | None = None
    review_suggestion: str | None = None
    review_reason: str | None = None
    review_disputed: bool = False


class DeckCardsOut(BaseModel):
    cards: list[DeckCardOut]


class WordDraft(BaseModel):
    """AI output for a saved word; untrusted until checked."""

    translation: str = Field(min_length=1, max_length=200)
    example: str = Field(min_length=1, max_length=500)
    example_translation: str = Field(min_length=1, max_length=500)
    usage_note: str | None = Field(default=None, max_length=300)


class PublishOut(BaseModel):
    """A public deck after a publish call: what other learners can see and what is still waiting."""

    deck: DeckOut
    listed: int
    pending: int
    flagged: int
    blocked: int


class PublicDeckOut(BaseModel):
    deck_id: uuid.UUID
    language: str
    title: str
    description: str | None
    card_count: int  # listed cards only


class PublicDecksOut(BaseModel):
    decks: list[PublicDeckOut]


class PublicCardOut(BaseModel):
    front: str
    back: str
    example: str
    example_back: str
    usage_note: str | None
    register: Register = Field()
    variety: str | None


class PublicCardsOut(BaseModel):
    deck: PublicDeckOut
    cards: list[PublicCardOut]


class QueueItemOut(BaseModel):
    """A public text waiting for an admin: a flagged card, or a blocked card or deck whose author appealed."""

    kind: Literal["card", "deck"]
    id: uuid.UUID
    deck_id: uuid.UUID
    deck_title: str
    language: str
    author_id: uuid.UUID
    reason: Literal["review", "sample", "appeal"]
    version: datetime  # send it back with the decision; a text edited since then answers 409
    block_category: str | None
    description: str | None = None
    front: str | None = None
    back: str | None = None
    example: str | None = None
    example_back: str | None = None
    usage_note: str | None = None
    register: Register | None = None
    variety: str | None = None
    review_verdict: Verdict | None = None
    review_register: Register | None = None
    review_suggestion: str | None = None
    review_reason: str | None = None
    review_disputed: bool = False


class QueueOut(BaseModel):
    items: list[QueueItemOut]


class DecisionIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    approve: bool
    version: datetime
    category: Category | None = None  # shown to the author when blocking; `other` when left out
    reason: str = Field(min_length=1, max_length=500)  # for the admin action log only


class CardEditIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    front: str | None = Field(default=None, min_length=1, max_length=80)
    back: str | None = Field(default=None, min_length=1, max_length=200)
    example: str | None = Field(default=None, min_length=1, max_length=500)
    example_back: str | None = Field(default=None, min_length=1, max_length=500)
    usage_note: str | None = Field(default=None, max_length=300)

    @field_validator("front", "back", "example", "example_back")
    @classmethod
    def reject_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("can't be null")
        return value


class CardDecisionIn(DecisionIn):
    edit: CardEditIn | None = None  # the admin's fix of the text, listed with it

    @model_validator(mode="after")
    def _edit_only_when_listing(self) -> CardDecisionIn:
        if self.edit is not None and not self.approve:
            raise ValueError("edit only goes with approve")
        return self

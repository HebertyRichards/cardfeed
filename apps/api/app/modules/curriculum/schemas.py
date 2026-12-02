import uuid
from itertools import pairwise
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.modules.curriculum.models import CardFlag, CardStatus, Level

LanguageCode = Annotated[str, StringConstraints(pattern=r"^[a-z]{2,3}(-[A-Z]{2})?$")]
# Letters and digits in any script, spaces, apostrophes and hyphens: no braces, quotes or punctuation that
# could pass for an instruction to the AI.
Word = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60, pattern=r"^[\w' -]+$")
]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class LanguageIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    code: LanguageCode
    name: str = Field(min_length=1, max_length=64)
    target: bool
    native: bool


class LanguageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: str
    name: str
    target: bool
    native: bool


def bands_increasing(bands: dict[Level, int]) -> bool:
    ranks = [bands[level] for level in Level if level in bands]
    return bool(ranks) and ranks[0] >= 1 and all(a < b for a, b in pairwise(ranks))


class BandsIn(BaseModel):
    """Highest frequency rank per level, increasing from A1 to C2."""

    model_config = ConfigDict(extra="forbid")

    bands: dict[Level, int] = Field(min_length=1)

    @field_validator("bands")
    @classmethod
    def increasing(cls, bands: dict[Level, int]) -> dict[Level, int]:
        if not bands_increasing(bands):
            raise ValueError("ranks must be positive and increase with the level")
        return bands


class ImportWordIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rank: int = Field(ge=1, le=1_000_000)
    word: Word


class ImportIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    source_name: str = Field(min_length=1, max_length=200)
    license: str = Field(min_length=1, max_length=100)
    words: list[ImportWordIn] = Field(min_length=1, max_length=5000)


class ImportOut(BaseModel):
    added: int
    skipped: int


class FillOut(BaseModel):
    filled: int
    flagged: int
    pending: int


class PublishOut(BaseModel):
    published: int
    flagged: int


class CardIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    front: str = Field(min_length=1, max_length=200)
    back: str = Field(min_length=1, max_length=200)
    example: str = Field(min_length=1, max_length=500)
    example_back: str = Field(min_length=1, max_length=500)
    usage_note: str | None = Field(default=None, min_length=1, max_length=300)
    part_of_speech: str | None = Field(default=None, min_length=1, max_length=32)


class CardPatchIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    front: str | None = Field(default=None, min_length=1, max_length=200)
    back: str | None = Field(default=None, min_length=1, max_length=200)
    example: str | None = Field(default=None, min_length=1, max_length=500)
    example_back: str | None = Field(default=None, min_length=1, max_length=500)
    usage_note: str | None = Field(default=None, min_length=1, max_length=300)
    part_of_speech: str | None = Field(default=None, min_length=1, max_length=32)

    @field_validator("front", "back", "example", "example_back")
    @classmethod
    def reject_null_required(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("field cannot be null")
        return value


class CardOut(BaseModel):
    """A published card with its translation in one native language; what other modules get."""

    id: uuid.UUID
    language: str
    level: Level
    position: int
    front: str
    back: str
    example: str
    example_back: str
    usage_note: str | None
    part_of_speech: str | None
    audio_asset_id: uuid.UUID | None = None
    example_audio_asset_id: uuid.UUID | None = None


class AdminCardOut(BaseModel):
    id: uuid.UUID
    level: Level
    position: int
    status: CardStatus
    flag: CardFlag | None
    flag_note: str | None
    rank: int | None
    front: str
    back: str | None
    example: str | None
    example_back: str | None
    usage_note: str | None
    part_of_speech: str | None


class DraftItem(BaseModel):
    """One entry of the AI's answer: untrusted, so fields are bounded and the word must match a request."""

    model_config = ConfigDict(extra="ignore")

    word: Text
    lemma: str = Field(min_length=1, max_length=60)
    part_of_speech: str = Field(min_length=1, max_length=32)
    translation: str = Field(min_length=1, max_length=200)
    example: str = Field(min_length=1, max_length=500)
    example_translation: str = Field(min_length=1, max_length=500)
    usage_note: str | None = Field(default=None, min_length=1, max_length=300)


class DraftBatch(BaseModel):
    model_config = ConfigDict(extra="ignore")

    items: list[DraftItem] = Field(max_length=100)


class VerdictItem(BaseModel):
    """The reviewing model's answer for one card: untrusted, only ever shown to an admin."""

    model_config = ConfigDict(extra="ignore")

    word: Text
    ok: bool
    reason: str | None = Field(default=None, max_length=300)


class VerdictBatch(BaseModel):
    model_config = ConfigDict(extra="ignore")

    items: list[VerdictItem] = Field(max_length=100)

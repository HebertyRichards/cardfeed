import uuid
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Reason = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=500)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Body = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class LevelOut(BaseModel):
    language: str
    level: str


class AdminUserOut(BaseModel):
    id: uuid.UUID
    email: str
    role: Literal["user", "admin"]
    email_verified: bool
    created_at: datetime
    plan: Literal["free", "vip"]
    status: Literal["active", "paused", "canceled", "expired"]
    current_period_end: datetime | None
    levels: list[LevelOut]


class AdminUsersOut(BaseModel):
    users: list[AdminUserOut]


class CourtesyIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    days: int = Field(ge=1, le=365)
    reason: Reason


class PromoIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    credits: int = Field(ge=1, le=100)
    days: int = Field(ge=1, le=90)
    reason: Reason


class CourtesyEndIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: Reason


class UsageOut(BaseModel):
    calls: int
    input_tokens: int
    output_tokens: int
    cost_usd: float | None


class FeatureUsageOut(UsageOut):
    feature: Literal["tutor", "word"]


class DayUsageOut(BaseModel):
    day: date
    calls: int
    cost_usd: float | None


class UserUsageOut(BaseModel):
    days: int
    by_feature: list[FeatureUsageOut]
    by_day: list[DayUsageOut]


class PlanUsageOut(UsageOut):
    plan: str


class TopUserOut(UsageOut):
    user_id: uuid.UUID
    email: str
    plan: Literal["free", "vip"]


class UsageOverviewOut(BaseModel):
    days: int
    by_plan: list[PlanUsageOut]
    top_users: list[TopUserOut]


class ActionOut(BaseModel):
    id: uuid.UUID
    created_at: datetime
    admin_email: str
    action: Literal[
        "courtesy_granted",
        "courtesy_ended",
        "promo_granted",
        "changelog_created",
        "changelog_edited",
        "changelog_published",
        "changelog_deleted",
        "deck_card_listed",
        "deck_card_blocked",
        "deck_listed",
        "deck_blocked",
    ]
    target_email: str | None
    target_content_id: uuid.UUID | None  # the public deck or deck card an admin ruled on
    reason: str | None
    until: datetime | None


class ActionsOut(BaseModel):
    actions: list[ActionOut]


class ChangelogIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title
    body: Body


class ChangelogEditIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title | None = None
    body: Body | None = None


class ChangelogEntryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    body: str
    published_at: datetime | None
    created_at: datetime
    updated_at: datetime


class ChangelogEntriesOut(BaseModel):
    entries: list[ChangelogEntryOut]


class PublishedEntryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    body: str
    published_at: datetime


class PublishedEntriesOut(BaseModel):
    entries: list[PublishedEntryOut]

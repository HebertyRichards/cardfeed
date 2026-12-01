from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


class PauseIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    accept_terms: Literal[True]


class PauseStatusOut(BaseModel):
    plan: Literal["free", "vip"]
    status: Literal["active", "paused"]
    can_pause: bool
    can_resume: bool
    paused_at: datetime | None
    min_resume_at: datetime | None
    max_resume_at: datetime | None

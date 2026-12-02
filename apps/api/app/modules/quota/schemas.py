from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class AudioQuotaOut(BaseModel):
    period: Literal["day", "week"]
    used: int
    limit: int
    resets_at: datetime
    promo_credits: int
    promo_expires_at: datetime | None

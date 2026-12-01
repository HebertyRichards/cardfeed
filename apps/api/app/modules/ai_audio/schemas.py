from datetime import datetime

from pydantic import BaseModel


class AudioUrlOut(BaseModel):
    url: str
    expires_at: datetime

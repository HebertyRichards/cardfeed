import uuid
from datetime import datetime

from pydantic import BaseModel


class AudioUrlOut(BaseModel):
    url: str
    expires_at: datetime


class DynamicAudioOut(BaseModel):
    audio_asset_id: uuid.UUID
    url: str
    expires_at: datetime


class CatalogFillOut(BaseModel):
    filled: int
    remaining: int

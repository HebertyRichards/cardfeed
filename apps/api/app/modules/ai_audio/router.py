import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.modules.ai_audio import service
from app.modules.ai_audio.schemas import AudioUrlOut
from app.modules.ai_audio.service import StorageDep
from app.modules.billing.service import ActiveUser

router = APIRouter(prefix="/audio", tags=["audio"])

Db = Annotated[AsyncSession, Depends(get_session)]


@router.get(
    "/{audio_asset_id}",
    summary="Audio URL",
    description="A presigned URL, valid for 1 hour, to play one audio file straight from the bucket. Catalog "
    "audio (BR-007) is open to any signed-in user; dynamic audio only to its owner, 404 for anyone else. "
    "503 STORAGE_UNAVAILABLE when no bucket is configured.",
)
async def audio_url(
    audio_asset_id: uuid.UUID, user: ActiveUser, db: Db, storage: StorageDep, response: Response
) -> AudioUrlOut:
    response.headers["Cache-Control"] = "private, no-store"
    return await service.audio_url(db, storage, audio_asset_id, user.id)

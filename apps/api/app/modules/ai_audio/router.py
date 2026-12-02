import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.redis.session import RedisDep
from app.modules.ai_audio import service, voice
from app.modules.ai_audio.schemas import AudioUrlOut, CatalogFillOut, DynamicAudioOut
from app.modules.ai_audio.service import ChatDep, SpeechDep, StorageDep
from app.modules.auth.service import AdminUser
from app.modules.billing.service import ActiveUser, ActiveVerifiedUser
from app.modules.curriculum.service import Level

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


@router.post(
    "/tutor/{message_id}",
    summary="Speak a tutor reply",
    description="Dynamic audio (BR-008): a spoken version of one of the learner's tutor replies, at most 300 "
    "characters (long replies are summarized first), generated once and charged to the audio quota once. "
    "Returns its id and a presigned URL valid for 1 hour. 404 for anyone else's message, 429 "
    "AUDIO_QUOTA_REACHED, 503 AUDIO_DISABLED when voice is off, AI_UNAVAILABLE when the voice failed (the "
    "unit is given back).",
)
async def tutor_audio(
    message_id: uuid.UUID,
    user: ActiveVerifiedUser,
    db: Db,
    redis: RedisDep,
    chat: ChatDep,
    speech: SpeechDep,
    storage: StorageDep,
    response: Response,
) -> DynamicAudioOut:
    response.headers["Cache-Control"] = "private, no-store"
    return await voice.tutor_audio(db, redis, chat, speech, storage, user, message_id)


@router.post(
    "/catalog/{language}/{level}/fill",
    summary="Generate catalog audio",
    description="Admin only. Speaks the word and the example of the next 10 published cards of a level that "
    "have no audio yet (BR-007), once for everyone and outside any quota. Call again until `remaining` is 0.",
)
async def fill_catalog(
    language: Annotated[str, Path(pattern=r"^[a-z]{2,3}(-[A-Z]{2})?$")],
    level: Level,
    _: AdminUser,
    db: Db,
    redis: RedisDep,
    speech: SpeechDep,
    storage: StorageDep,
) -> CatalogFillOut:
    return await voice.fill_catalog(db, redis, speech, storage, language, level)

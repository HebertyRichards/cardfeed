import uuid
from datetime import timedelta
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import utcnow
from app.core.error_codes import ErrorCode
from app.core.errors import AppError
from app.core.storage import Storage
from app.modules.ai_audio.chat import ChatMessage, ChatModel
from app.modules.ai_audio.guard import clean_text, clean_word
from app.modules.ai_audio.models import AudioAsset
from app.modules.ai_audio.schemas import AudioUrlOut

__all__ = [
    "ChatDep",
    "ChatMessage",
    "ChatModel",
    "StorageDep",
    "audio_url",
    "clean_text",
    "clean_word",
    "get_chat",
    "get_storage",
    "store_audio",
]

AUDIO_TYPES = {"audio/mpeg": "mp3", "audio/ogg": "ogg", "audio/wav": "wav"}
URL_TTL = timedelta(hours=1)
MAX_AUDIO_BYTES = 2 * 1024 * 1024


def get_chat(request: Request) -> ChatModel:
    chat: ChatModel = request.app.state.chat
    return chat


def get_storage(request: Request) -> Storage:
    storage: Storage = request.app.state.storage
    return storage


ChatDep = Annotated[ChatModel, Depends(get_chat)]
StorageDep = Annotated[Storage, Depends(get_storage)]


async def store_audio(
    db: AsyncSession, storage: Storage, data: bytes, content_type: str, owner_id: uuid.UUID | None
) -> uuid.UUID:
    """Uploads generated audio and records it. The key is built here, never taken from input: catalog
    audio under `catalog/`, a user's dynamic audio under `users/{id}/`."""
    extension = AUDIO_TYPES.get(content_type)
    if extension is None or not data or len(data) > MAX_AUDIO_BYTES:
        raise AppError(ErrorCode.BAD_REQUEST)
    asset_id = uuid.uuid4()
    prefix = f"users/{owner_id}" if owner_id else "catalog"
    key = f"{prefix}/{asset_id}.{extension}"
    await storage.put(key, data, content_type)
    db.add(
        AudioAsset(
            id=asset_id, owner_id=owner_id, storage_key=key, content_type=content_type, size_bytes=len(data)
        )
    )
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise AppError(ErrorCode.CONFLICT) from exc
    return asset_id


async def audio_url(
    db: AsyncSession, storage: Storage, asset_id: uuid.UUID, user_id: uuid.UUID
) -> AudioUrlOut:
    """Catalog audio for any signed-in user; dynamic audio only for its owner (404 otherwise)."""
    asset = await db.get(AudioAsset, asset_id)
    if asset is None or (asset.owner_id is not None and asset.owner_id != user_id):
        raise AppError(ErrorCode.NOT_FOUND)
    return AudioUrlOut(url=storage.url(asset.storage_key, URL_TTL), expires_at=utcnow() + URL_TTL)

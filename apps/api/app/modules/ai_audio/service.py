import asyncio
import logging
import uuid
from collections.abc import Sequence
from datetime import date, datetime, timedelta
from typing import Annotated, NamedTuple

from fastapi import Depends, Request
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import utcnow
from app.core.error_codes import ErrorCode
from app.core.errors import AppError
from app.core.storage import Storage
from app.modules.ai_audio.chat import ChatMessage, ChatModel, Completion, Tier
from app.modules.ai_audio.guard import clean_text, clean_word
from app.modules.ai_audio.models import AIFeature, AIUsage, AudioAsset
from app.modules.ai_audio.schemas import AudioUrlOut
from app.modules.ai_audio.speech import Speech

__all__ = [
    "AIFeature",
    "ChatDep",
    "ChatMessage",
    "ChatModel",
    "SpeechDep",
    "StorageDep",
    "Usage",
    "asset_by_source",
    "audio_url",
    "chat_for_user",
    "chats_for_user",
    "clean_text",
    "clean_word",
    "get_chat",
    "get_speech",
    "get_storage",
    "release_sources",
    "store_audio",
    "top_users",
    "upload_audio",
    "usage_by_day",
    "usage_by_feature",
    "usage_by_plan",
]

AUDIO_TYPES = {"audio/mpeg": "mp3", "audio/ogg": "ogg", "audio/wav": "wav"}
logger = logging.getLogger("cardfeed.ai")

URL_TTL = timedelta(hours=1)
MAX_AUDIO_BYTES = 2 * 1024 * 1024


def get_chat(request: Request) -> ChatModel:
    chat: ChatModel = request.app.state.chat
    return chat


def get_speech(request: Request) -> Speech:
    speech: Speech = request.app.state.speech
    return speech


def get_storage(request: Request) -> Storage:
    storage: Storage = request.app.state.storage
    return storage


ChatDep = Annotated[ChatModel, Depends(get_chat)]
StorageDep = Annotated[Storage, Depends(get_storage)]
SpeechDep = Annotated[Speech, Depends(get_speech)]


async def upload_audio(
    storage: Storage,
    data: bytes,
    content_type: str,
    owner_id: uuid.UUID | None,
    source: str | None = None,
) -> AudioAsset:
    """Uploads generated audio and returns its row, not yet added to a session. The key is built here,
    never taken from input: catalog audio under `catalog/`, a user's dynamic audio under `users/{id}/`."""
    extension = AUDIO_TYPES.get(content_type)
    if extension is None or not data or len(data) > MAX_AUDIO_BYTES:
        raise AppError(ErrorCode.BAD_REQUEST)
    asset_id = uuid.uuid4()
    prefix = f"users/{owner_id}" if owner_id else "catalog"
    key = f"{prefix}/{asset_id}.{extension}"
    await storage.put(key, data, content_type)
    return AudioAsset(
        id=asset_id,
        owner_id=owner_id,
        storage_key=key,
        content_type=content_type,
        size_bytes=len(data),
        source=source,
    )


async def store_audio(
    db: AsyncSession,
    storage: Storage,
    data: bytes,
    content_type: str,
    owner_id: uuid.UUID | None,
    source: str | None = None,
) -> uuid.UUID:
    """Uploads generated audio and records it; 409 CONFLICT when its source already has audio."""
    asset = await upload_audio(storage, data, content_type, owner_id, source)
    db.add(asset)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise AppError(ErrorCode.CONFLICT) from exc
    return asset.id


async def asset_by_source(db: AsyncSession, owner_id: uuid.UUID, source: str) -> uuid.UUID | None:
    asset_id: uuid.UUID | None = await db.scalar(
        select(AudioAsset.id).where(AudioAsset.owner_id == owner_id, AudioAsset.source == source)
    )
    return asset_id


async def release_sources(db: AsyncSession, asset_ids: Sequence[uuid.UUID]) -> None:
    """Frees the source of audio no longer in use (a catalog card whose text changed), so the next fill can
    store new audio under it. The old files stay; the caller commits."""
    if asset_ids:
        await db.execute(update(AudioAsset).where(AudioAsset.id.in_(asset_ids)).values(source=None))


async def audio_url(
    db: AsyncSession, storage: Storage, asset_id: uuid.UUID, user_id: uuid.UUID
) -> AudioUrlOut:
    """Catalog audio for any signed-in user; dynamic audio only for its owner (404 otherwise)."""
    asset = await db.get(AudioAsset, asset_id)
    if asset is None or (asset.owner_id is not None and asset.owner_id != user_id):
        raise AppError(ErrorCode.NOT_FOUND)
    return AudioUrlOut(url=storage.url(asset.storage_key, URL_TTL), expires_at=utcnow() + URL_TTL)


class Usage(NamedTuple):
    calls: int
    input_tokens: int
    output_tokens: int
    cost_micro_usd: int | None  # None when no call in the group had a known price


async def chat_for_user(
    db: AsyncSession,
    chat: ChatModel,
    user_id: uuid.UUID,
    plan: str,
    feature: AIFeature,
    messages: list[ChatMessage],
    max_tokens: int = 512,
    tier: Tier = "main",
) -> str | None:
    """A chat call made for a learner. Every answered call is logged with its tokens and cost (never the
    text), even when its body turns out unusable, because the provider bills it anyway."""
    done = await chat.reply(messages, max_tokens, tier)
    if done is None:
        return None
    db.add(
        AIUsage(
            user_id=user_id,
            feature=feature,
            plan=plan,
            model=done.model,
            input_tokens=done.input_tokens,
            output_tokens=done.output_tokens,
            cost_micro_usd=done.cost_micro_usd,
        )
    )
    try:
        await db.commit()
    except SQLAlchemyError:
        # Treated as a failed call, so callers give the unit back (BR-019): no unlogged answer goes out.
        await db.rollback()
        logger.exception("AI usage not logged feature=%s", feature.value)
        return None
    return done.text


CONCURRENT_CALLS = 4


async def chats_for_user(
    db: AsyncSession,
    chat: ChatModel,
    user_id: uuid.UUID,
    plan: str,
    feature: AIFeature,
    conversations: Sequence[list[ChatMessage]],
    max_tokens: int = 512,
    tier: Tier = "main",
) -> list[str | None]:
    """Several calls for one learner, a few at a time, with the same rules as `chat_for_user`: every answered
    call is logged, in one commit, and a failed log counts as no answer at all."""
    gate = asyncio.Semaphore(CONCURRENT_CALLS)

    async def one(messages: list[ChatMessage]) -> Completion | None:
        async with gate:
            return await chat.reply(messages, max_tokens, tier)

    done = await asyncio.gather(*(one(messages) for messages in conversations))
    rows = [
        AIUsage(
            user_id=user_id,
            feature=feature,
            plan=plan,
            model=d.model,
            input_tokens=d.input_tokens,
            output_tokens=d.output_tokens,
            cost_micro_usd=d.cost_micro_usd,
        )
        for d in done
        if d is not None
    ]
    if rows:
        db.add_all(rows)
        try:
            await db.commit()
        except SQLAlchemyError:
            await db.rollback()
            logger.exception("AI usage not logged feature=%s", feature.value)
            return [None] * len(done)
    return [d.text if d is not None else None for d in done]


_TOTALS = (
    func.count(AIUsage.id),
    func.coalesce(func.sum(AIUsage.input_tokens), 0),
    func.coalesce(func.sum(AIUsage.output_tokens), 0),
    func.sum(AIUsage.cost_micro_usd),
)


async def usage_by_feature(db: AsyncSession, user_id: uuid.UUID, since: datetime) -> dict[AIFeature, Usage]:
    rows = await db.execute(
        select(AIUsage.feature, *_TOTALS)
        .where(AIUsage.user_id == user_id, AIUsage.created_at >= since)
        .group_by(AIUsage.feature)
    )
    return {feature: Usage(calls, inp, out, cost) for feature, calls, inp, out, cost in rows}


async def usage_by_day(
    db: AsyncSession, user_id: uuid.UUID, since: datetime
) -> list[tuple[date, int, int | None]]:
    """Calls and cost per UTC day, oldest first."""
    day = func.date(AIUsage.created_at)
    rows = await db.execute(
        select(day, func.count(AIUsage.id), func.sum(AIUsage.cost_micro_usd))
        .where(AIUsage.user_id == user_id, AIUsage.created_at >= since)
        .group_by(day)
        .order_by(day)
    )
    # PostgreSQL returns a date and SQLite an ISO string.
    return [(d if isinstance(d, date) else date.fromisoformat(d), calls, cost) for d, calls, cost in rows]


async def usage_by_plan(db: AsyncSession, since: datetime) -> dict[str, Usage]:
    rows = await db.execute(
        select(AIUsage.plan, *_TOTALS).where(AIUsage.created_at >= since).group_by(AIUsage.plan)
    )
    return {plan: Usage(calls, inp, out, cost) for plan, calls, inp, out, cost in rows}


async def top_users(db: AsyncSession, since: datetime, limit: int) -> list[tuple[uuid.UUID, Usage]]:
    """The learners with the highest AI cost, then the most tokens."""
    cost = func.sum(AIUsage.cost_micro_usd)
    tokens = func.sum(AIUsage.input_tokens + AIUsage.output_tokens)
    rows = await db.execute(
        select(AIUsage.user_id, *_TOTALS)
        .where(AIUsage.created_at >= since)
        .group_by(AIUsage.user_id)
        .order_by(cost.desc().nulls_last(), tokens.desc(), AIUsage.user_id)
        .limit(limit)
    )
    return [(user_id, Usage(calls, inp, out, cost)) for user_id, calls, inp, out, cost in rows]

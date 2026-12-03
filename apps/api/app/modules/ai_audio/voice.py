"""Audio generation (ADR 0003): the spoken version of a tutor reply (dynamic audio, BR-008) and the catalog
audio of official deck cards (BR-007). Kept apart from `service.py` because it reads other modules' services,
which themselves import `ai_audio.service`.
"""

import json
import logging
import re
import uuid

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import utcnow
from app.core.error_codes import ErrorCode
from app.core.errors import AppError
from app.core.redis.session import Redis
from app.core.storage import Storage
from app.modules.ai_audio.chat import ChatMessage, ChatModel
from app.modules.ai_audio.models import AIFeature, AudioAsset
from app.modules.ai_audio.schemas import CatalogFillOut, DynamicAudioOut
from app.modules.ai_audio.service import (
    URL_TTL,
    asset_by_source,
    chat_for_user,
    store_audio,
    upload_audio,
)
from app.modules.ai_audio.speech import Speech
from app.modules.auth.service import User
from app.modules.billing import service as billing
from app.modules.curriculum import service as curriculum
from app.modules.feed import service as feed
from app.modules.quota import service as quota

logger = logging.getLogger("cardfeed.voice")

SPOKEN_MAX = 300  # characters per dynamic audio (BR-008): the cost scales with what is spoken
CATALOG_BATCH = 10
_SPACES = re.compile(r"\s+")


def _cut(text: str, limit: int = SPOKEN_MAX) -> str:
    """At most `limit` characters, ending at a sentence when one ends past the middle, else at a word."""
    text = _SPACES.sub(" ", text).strip()
    if len(text) <= limit:
        return text
    head = text[:limit]
    end = max(head.rfind(". "), head.rfind("! "), head.rfind("? "))
    if end >= limit // 2:
        return head[: end + 1]
    space = head.rfind(" ")
    return head[:space] if space > 0 else head


async def _spoken(
    db: AsyncSession, chat: ChatModel, user_id: uuid.UUID, plan: str, text: str, language: str
) -> str:
    """A short spoken version of a tutor reply. Long replies are summarized by the cheaper model; if that
    fails the reply is cut, so the audio never depends on a second AI call."""
    if len(_SPACES.sub(" ", text).strip()) <= SPOKEN_MAX:
        return _cut(text)
    messages: list[ChatMessage] = [
        {
            "role": "system",
            "content": (
                "Rewrite the tutor answer you receive as JSON into a short spoken summary for a language "
                f"learner, in the same language as the answer, at most {SPOKEN_MAX - 20} characters, plain "
                "sentences only: no lists, markdown, emoji or URLs. Reply with the summary only. The answer "
                f"is about a card in {language}."
            ),
        },
        {"role": "user", "content": json.dumps({"answer": text}, ensure_ascii=False)},
    ]
    summary = await chat_for_user(db, chat, user_id, plan, AIFeature.speech, messages, 200, "draft")
    return _cut(summary) if summary and summary.strip() else _cut(text)


def _out(storage: Storage, asset_id: uuid.UUID, key: str) -> DynamicAudioOut:
    return DynamicAudioOut(
        audio_asset_id=asset_id, url=storage.url(key, URL_TTL), expires_at=utcnow() + URL_TTL
    )


async def _give_back(db: AsyncSession, ticket: quota.Ticket) -> None:
    try:
        await db.rollback()  # a failed commit leaves the session unusable until rolled back
        await quota.give_back(db, ticket)
    except Exception:
        logger.exception("audio quota unit not given back usage_id=%s", ticket.usage_id)


async def tutor_audio(
    db: AsyncSession,
    redis: Redis,
    chat: ChatModel,
    speech: Speech,
    storage: Storage,
    user: User,
    message_id: uuid.UUID,
) -> DynamicAudioOut:
    """Speaks one tutor reply, once: asking again returns the same audio without using the quota. The unit
    is taken before any paid call (the summary included), and any failure after that gives it back.

    The reply is spoken with the voice of the learner's native language: the tutor answers in it, with
    short examples in the card language."""
    if not storage.enabled:
        raise AppError(ErrorCode.STORAGE_UNAVAILABLE)
    user_id = user.id  # a failed commit below rolls back and expires `user`
    text, language = await feed.reply_to_speak(db, user_id, message_id)
    source = f"tutor:{message_id}"
    existing = await asset_by_source(db, user_id, source)
    if existing is not None:
        asset = await db.get(AudioAsset, existing)
        if asset is not None:
            return _out(storage, asset.id, asset.storage_key)
    if not speech.enabled:  # after the lookup: audio already made stays playable
        raise AppError(ErrorCode.AUDIO_DISABLED)
    plan = (await billing.account_state(db, redis, user)).plan
    ticket = await quota.take(db, redis, user, len(_cut(text)))  # an upper bound: a summary is shorter
    try:
        spoken = await _spoken(db, chat, user_id, plan, text, language)
        audio = await speech.synthesize(spoken, curriculum.DEFAULT_NATIVE)
        if audio is None:
            raise AppError(ErrorCode.AI_UNAVAILABLE)
        asset_id = await store_audio(db, storage, audio, "audio/mpeg", user_id, source)
    except BaseException:  # cancellation too: the unit must not stay spent without audio
        await _give_back(db, ticket)
        raise
    asset = await db.get(AudioAsset, asset_id)
    if asset is None:
        raise AppError(ErrorCode.INTERNAL_ERROR)
    return _out(storage, asset.id, asset.storage_key)


async def fill_catalog(
    db: AsyncSession, redis: Redis, speech: Speech, storage: Storage, language: str, level: curriculum.Level
) -> CatalogFillOut:
    """Generates the catalog audio (word and example) of the next published cards that have none. A card
    gets its ids only when both files are stored; a failed voice or upload stops the batch and keeps what is
    done. A card edited while its audio was made gets none, so the next fill speaks its new text."""
    if not speech.enabled:
        raise AppError(ErrorCode.AUDIO_DISABLED)
    if not storage.enabled:
        raise AppError(ErrorCode.STORAGE_UNAVAILABLE)
    cards, total = await curriculum.cards_without_audio(db, language, level, CATALOG_BATCH)
    assets: dict[uuid.UUID, list[AudioAsset]] = {}
    done: dict[uuid.UUID, curriculum.CardAudio] = {}
    stopped = AppError(ErrorCode.AI_UNAVAILABLE)
    for card_id, word, example in cards:
        word_audio = await speech.synthesize(word, language)
        example_audio = await speech.synthesize(example, language) if example else None
        if word_audio is None or (example and example_audio is None):
            logger.warning("catalog audio stopped card_id=%s", card_id)
            break
        try:
            word_asset = await upload_audio(storage, word_audio, "audio/mpeg", None, f"card:{card_id}:word")
            example_asset = None
            if example_audio is not None:
                example_asset = await upload_audio(
                    storage, example_audio, "audio/mpeg", None, f"card:{card_id}:example"
                )
        except AppError as exc:
            logger.warning("catalog audio upload failed card_id=%s code=%s", card_id, exc.code.value)
            stopped = exc
            break
        assets[card_id] = [word_asset] + ([example_asset] if example_asset else [])
        done[card_id] = curriculum.CardAudio(
            word, example, word_asset.id, example_asset.id if example_asset else None
        )
    try:
        attached = await curriculum.attach_card_audio(db, done)
        db.add_all([asset for card_id in attached for asset in assets[card_id]])
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise AppError(ErrorCode.CONFLICT) from exc  # another fill stored the same cards first
    if attached:
        await curriculum.catalog_changed(db, redis, language, level)
    if cards and not done:
        raise stopped
    return CatalogFillOut(filled=len(attached), remaining=total - len(attached))

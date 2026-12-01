import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.redis.session import RedisDep
from app.modules.ai_audio.service import ChatDep
from app.modules.auth.service import AdminUser
from app.modules.curriculum import service
from app.modules.curriculum.models import CardStatus, Level
from app.modules.curriculum.schemas import (
    AdminCardOut,
    BandsIn,
    CardIn,
    CardPatchIn,
    FillOut,
    ImportIn,
    ImportOut,
    LanguageCode,
    LanguageIn,
    LanguageOut,
)

router = APIRouter(prefix="/curriculum", tags=["curriculum"])

Db = Annotated[AsyncSession, Depends(get_session)]
Native = LanguageCode


@router.get(
    "/languages",
    summary="List languages",
    description="Admin only. Languages learners can study (target) and read translations in (native).",
)
async def list_languages(_: AdminUser, db: Db) -> list[LanguageOut]:
    return await service.languages(db)


@router.put(
    "/languages",
    summary="Add or change a language",
    description="Admin only. Languages are data (ADR 0008): adding one needs no deploy.",
)
async def save_language(body: LanguageIn, _: AdminUser, db: Db) -> LanguageOut:
    return await service.save_language(db, body)


@router.put(
    "/{language}/bands",
    summary="Set the level bands",
    description="Admin only. Highest frequency rank per CEFR level for this language; imported words fall "
    "into the first level whose rank they don't pass.",
)
async def set_bands(language: LanguageCode, body: BandsIn, _: AdminUser, db: Db) -> dict[Level, int]:
    return await service.set_bands(db, language, body)


@router.post(
    "/{language}/imports",
    status_code=201,
    summary="Import a frequency word list",
    description="Admin only. Adds the words of an openly licensed frequency list (source and license "
    "recorded) as pending cards ordered by rank. Words already in the language or beyond the last band are "
    "skipped.",
)
async def import_words(language: LanguageCode, body: ImportIn, _: AdminUser, db: Db) -> ImportOut:
    return await service.import_words(db, language, body)


@router.post(
    "/{language}/drafts/fill",
    summary="Draft the next pending cards",
    description="Admin only. Asks the AI for part of speech, translation and example of the next 25 pending "
    "cards. The result is a draft an admin reviews and publishes; 503 when the AI is unavailable.",
)
async def fill_drafts(
    language: LanguageCode, _: AdminUser, db: Db, chat: ChatDep, native: Native = service.DEFAULT_NATIVE
) -> FillOut:
    return await service.fill_drafts(db, chat, language, native)


@router.get(
    "/{language}/{level}/cards",
    summary="List a level's cards",
    description="Admin only. Cards of one language and CEFR level in curriculum order, any status (BR-001). "
    "Learners get published cards through the daily feed, never the whole level.",
)
async def list_cards(
    language: LanguageCode,
    level: Level,
    _: AdminUser,
    db: Db,
    status: CardStatus | None = None,
    native: Native = service.DEFAULT_NATIVE,
) -> list[AdminCardOut]:
    return await service.admin_cards(db, language, level, status, native)


@router.post(
    "/{language}/{level}/cards",
    status_code=201,
    summary="Add a card",
    description="Admin only. Adds a draft at the end of the level; the position is never sent by the client "
    "(BR-001).",
)
async def create_card(
    language: LanguageCode,
    level: Level,
    body: CardIn,
    _: AdminUser,
    db: Db,
    native: Native = service.DEFAULT_NATIVE,
) -> AdminCardOut:
    return await service.create_card(db, language, level, body, native)


@router.patch(
    "/cards/{card_id}",
    summary="Edit a card",
    description="Admin only. Changes the text of a card and its translation in `native`; language, level, "
    "position and status stay.",
)
async def update_card(
    card_id: uuid.UUID,
    body: CardPatchIn,
    _: AdminUser,
    db: Db,
    redis: RedisDep,
    native: Native = service.DEFAULT_NATIVE,
) -> AdminCardOut:
    return await service.update_card(db, redis, card_id, body, native)


@router.post(
    "/cards/{card_id}/publish",
    summary="Publish a card",
    description="Admin only. Learners only get published cards. 409 when the example or the translation in "
    "`native` is missing.",
)
async def publish_card(
    card_id: uuid.UUID, _: AdminUser, db: Db, redis: RedisDep, native: Native = service.DEFAULT_NATIVE
) -> AdminCardOut:
    return await service.publish(db, redis, card_id, native)

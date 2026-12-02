import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.ratelimit import enforce
from app.core.redis.session import RedisDep
from app.modules.ai_audio.service import ChatDep
from app.modules.auth.service import AdminUser
from app.modules.billing.service import ActiveUser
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
    PublishOut,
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


@router.get(
    "/{language}/bands",
    summary="Get the level bands",
    description="Admin only. Highest frequency rank per CEFR level saved for this language; empty when "
    "no bands are set yet.",
)
async def get_bands(language: LanguageCode, _: AdminUser, db: Db) -> dict[Level, int]:
    return await service.bands(db, language)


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
    description="Admin only. The cheaper AI model drafts the next 50 pending cards (translation, example "
    "sentence and its translation, usage note when there is a trap), then checks them. Cards that fail a "
    "server check, an inflected form, the model's objections and a random sample are flagged for an admin "
    "(ADR 0010). 503, with nothing saved, when the AI is unavailable.",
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
    flagged: bool | None = None,
    native: Native = service.DEFAULT_NATIVE,
) -> list[AdminCardOut]:
    return await service.admin_cards(db, language, level, status, flagged, native)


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
    description="Admin only. Publishes one card after an admin looked at it and clears its flag. Learners "
    "only get published cards. 409 when the example or its translation in `native` is missing.",
)
async def publish_card(
    card_id: uuid.UUID, _: AdminUser, db: Db, redis: RedisDep, native: Native = service.DEFAULT_NATIVE
) -> AdminCardOut:
    return await service.publish(db, redis, card_id, native)


@router.post(
    "/cards/{card_id}/drop",
    summary="Drop a card",
    description="Admin only. Takes an unpublished card out of the track (an inflected form, a name); the "
    "word stays so a later import skips it. 409 for a published card.",
)
async def drop_card(card_id: uuid.UUID, _: AdminUser, db: Db) -> AdminCardOut:
    return await service.drop(db, card_id)


@router.post(
    "/cards/{card_id}/report",
    status_code=204,
    summary="Report a card",
    description="Any learner. Flags a published card for an admin (wrong translation, odd example); the card "
    "stays published. No free text is taken. Limited to 20 reports a day per user.",
)
async def report_card(card_id: uuid.UUID, user: ActiveUser, db: Db, redis: RedisDep) -> None:
    await enforce(redis, [(f"card-report:{user.id}", 20, 24 * 3600)])
    await service.report(db, card_id)


# Registered last: `/{language}/{level}/publish` would otherwise also match `/cards/{card_id}/publish`.
@router.post(
    "/{language}/{level}/publish",
    summary="Publish a level's checked drafts",
    description="Admin only. Publishes every complete draft of the level that has no flag; flagged drafts "
    "wait for an admin to edit, publish or drop them one by one (ADR 0010).",
)
async def publish_level(
    language: LanguageCode,
    level: Level,
    _: AdminUser,
    db: Db,
    redis: RedisDep,
    native: Native = service.DEFAULT_NATIVE,
) -> PublishOut:
    return await service.publish_level(db, redis, language, level, native)

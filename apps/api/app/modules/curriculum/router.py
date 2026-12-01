import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.redis.session import RedisDep
from app.modules.auth.service import AdminUser
from app.modules.curriculum import service
from app.modules.curriculum.models import Language, Level
from app.modules.curriculum.schemas import CardIn, CardOut, CardPatchIn

router = APIRouter(prefix="/curriculum", tags=["curriculum"])

Db = Annotated[AsyncSession, Depends(get_session)]


@router.get(
    "/{language}/{level}/cards",
    summary="List a level's cards",
    description="Admin only. Cards of one language and CEFR level in curriculum order (BR-001). Learners get "
    "cards through the daily feed, never the whole level.",
)
async def list_cards(
    language: Language, level: Level, _: AdminUser, db: Db, redis: RedisDep
) -> list[CardOut]:
    return await service.level_cards(db, redis, language, level)


@router.post(
    "/{language}/{level}/cards",
    status_code=201,
    summary="Add a card",
    description="Admin only. The server appends the card at the end of the level; the position is never sent "
    "by the client (BR-001).",
)
async def create_card(
    language: Language, level: Level, body: CardIn, _: AdminUser, db: Db, redis: RedisDep
) -> CardOut:
    return await service.create_card(db, redis, language, level, body)


@router.patch(
    "/cards/{card_id}",
    summary="Edit a card",
    description="Admin only. Changes the text of a card; language, level and position stay.",
)
async def update_card(
    card_id: uuid.UUID, body: CardPatchIn, _: AdminUser, db: Db, redis: RedisDep
) -> CardOut:
    return await service.update_card(db, redis, card_id, body)

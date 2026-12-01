import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.redis.session import RedisDep
from app.modules.auth.service import CurrentUser
from app.modules.curriculum.schemas import LanguageCode
from app.modules.srs import service
from app.modules.srs.schemas import ReviewIn, ReviewOut, TodayOut

router = APIRouter(prefix="/srs", tags=["srs"])

Db = Annotated[AsyncSession, Depends(get_session)]


@router.get(
    "/{language}/today",
    summary="Today's study queue",
    description="Releases the day's new cards (at most 5 per calendar day in the profile time zone, in "
    "curriculum order, BR-002) and returns them with the due reviews, which never count toward the 5 "
    "(BR-003). "
    "Calling it again the same day releases nothing more.",
)
async def today(language: LanguageCode, user: CurrentUser, db: Db, redis: RedisDep) -> TodayOut:
    return await service.today(db, redis, user.id, user.time_zone, language)


@router.post(
    "/cards/{card_id}/review",
    summary="Answer a card",
    description="Records 'again' or 'good' for a released card that is due. The server computes the next "
    "due_at; a card that is not due yet answers 409, a card the user never got answers 404.",
)
async def review(card_id: uuid.UUID, body: ReviewIn, user: CurrentUser, db: Db) -> ReviewOut:
    return await service.review(db, user.id, user.time_zone, card_id, body.grade == "good")

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.redis.session import RedisDep
from app.modules.ai_audio.service import ChatDep
from app.modules.billing.service import ActiveUser, ActiveVerifiedUser, entitlement
from app.modules.curriculum.service import LanguageCode
from app.modules.srs import service
from app.modules.srs.schemas import ReviewIn, ReviewOut, StudyCardOut, TodayOut, WordIn, WordsOut

router = APIRouter(prefix="/srs", tags=["srs"])

Db = Annotated[AsyncSession, Depends(get_session)]


@router.get(
    "/{language}/today",
    summary="Today's study queue",
    description="Releases the day's new cards (at most 5 per calendar day in the profile time zone, in "
    "curriculum order, BR-002) and returns them with the due reviews, which never count toward the 5 "
    "(BR-003), plus `next_review_at`, when the next studied card that is not due yet comes back (null when "
    "none). Calling it again the same day releases nothing more.",
)
async def today(language: LanguageCode, user: ActiveUser, db: Db, redis: RedisDep) -> TodayOut:
    return await service.today(db, redis, user.id, user.time_zone, language)


@router.post(
    "/cards/{card_id}/review",
    summary="Answer a card",
    description="Records 'again' or 'good' for a released card that is due. The server computes the next "
    "due_at; a card that is not due yet answers 409, a card the user never got answers 404.",
)
async def review(card_id: uuid.UUID, body: ReviewIn, user: ActiveUser, db: Db) -> ReviewOut:
    return await service.review(db, user.id, user.time_zone, card_id, body.grade == "good")


@router.post(
    "/{language}/words",
    status_code=201,
    summary="Save a personal word",
    description="Verified email only (BR-013). The word passes the prompt guard (422 PROMPT_REJECTED), the "
    "AI drafts its translation, an example and a usage note, and the card joins this learner's study at once "
    "without using one of the 5 daily new cards. Never shared and never in the exam (ADR 0008). Per-plan "
    "limit per local day (429 AI_LIMIT_REACHED); 409 WORD_EXISTS; 503 AI_UNAVAILABLE gives the unit back.",
)
async def add_word(
    language: LanguageCode, body: WordIn, user: ActiveVerifiedUser, db: Db, redis: RedisDep, chat: ChatDep
) -> StudyCardOut:
    plan = (await entitlement(db, redis, user.id)).plan.value
    return await service.add_word(db, redis, chat, user.id, plan, user.time_zone, language, body.word)


@router.get(
    "/{language}/words",
    summary="Personal words",
    description="The learner's own saved words in this language, newest first, at most 200.",
)
async def words(language: LanguageCode, user: ActiveUser, db: Db) -> WordsOut:
    return WordsOut(words=await service.words(db, user.id, language))


@router.delete(
    "/words/{card_id}",
    status_code=204,
    summary="Delete a personal word",
    description="Removes the learner's own personal card and its study state; 404 for any other card.",
)
async def delete_word(card_id: uuid.UUID, user: ActiveUser, db: Db) -> Response:
    await service.delete_word(db, user.id, card_id)
    return Response(status_code=204)

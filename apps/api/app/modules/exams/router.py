import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.redis.session import RedisDep
from app.modules.auth.service import CurrentUser
from app.modules.curriculum.schemas import LanguageCode
from app.modules.exams import service
from app.modules.exams.schemas import AttemptOut, ResultOut, StatusOut, SubmitIn

router = APIRouter(prefix="/exams", tags=["exams"])

Db = Annotated[AsyncSession, Depends(get_session)]


@router.get(
    "/{language}/status",
    summary="Level exam status",
    description="Current level, how many of its cards were reviewed at least once, whether the exam is "
    "unlocked (BR-004), when a failed attempt allows a new one (BR-006) and the open attempt, if any.",
)
async def exam_status(language: LanguageCode, user: CurrentUser, db: Db, redis: RedisDep) -> StatusOut:
    return await service.status(db, redis, user.id, language)


@router.post(
    "/{language}/attempts",
    status_code=201,
    summary="Start a level exam",
    description="Draws the questions on the server and stores the attempt with a deadline. Returns the "
    "open attempt instead when there is one. Never returns the answer key (BR-005). 409 when locked or "
    "cooling down.",
)
async def start_attempt(language: LanguageCode, user: CurrentUser, db: Db, redis: RedisDep) -> AttemptOut:
    return await service.start(db, redis, user.id, language)


@router.post(
    "/attempts/{exam_attempt_id}/submission",
    summary="Submit a level exam",
    description="Accepts one submission per attempt before its deadline, grades it on the server and "
    "promotes the level at 75% or more in the same transaction (BR-005). On fail, lists the cards to review "
    "and when the next attempt opens (BR-006).",
)
async def submit_attempt(exam_attempt_id: uuid.UUID, body: SubmitIn, user: CurrentUser, db: Db) -> ResultOut:
    return await service.submit(db, user.id, exam_attempt_id, body)

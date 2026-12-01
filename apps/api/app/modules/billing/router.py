from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.redis.session import RedisDep
from app.modules.auth.service import CurrentUser, VerifiedUser
from app.modules.billing import service
from app.modules.billing.schemas import PauseIn, PauseStatusOut

router = APIRouter(prefix="/billing", tags=["billing"])

Db = Annotated[AsyncSession, Depends(get_session)]


@router.get(
    "/status",
    summary="Plan and pause status",
    description="Plan, whether the account is paused and whether it can pause or resume now (BR-010). While "
    "paused it returns the pause dates; while it can pause it returns the dates a pause started now would "
    "have. Reachable while paused; a pause past its 6 months resumes here.",
)
async def pause_status(user: CurrentUser, db: Db, redis: RedisDep) -> PauseStatusOut:
    return await service.status(db, redis, user)


@router.post(
    "/pause",
    summary="Pause the account",
    description="Freezes a VIP account after it accepts the pause terms (BR-010). It can resume after 15 "
    "days and resumes on its own after 6 calendar months. 403 for a Free account or within 30 days of the "
    "last resume, 409 when already paused or while an exam attempt is open.",
)
async def pause(body: PauseIn, user: VerifiedUser, db: Db, redis: RedisDep) -> PauseStatusOut:
    return await service.pause(db, redis, user)


@router.post(
    "/resume",
    summary="Resume the account",
    description="Ends the pause and pushes every card's due date forward by the frozen time (BR-010). 409 "
    "before 15 days or when the account is not paused.",
)
async def resume(user: CurrentUser, db: Db, redis: RedisDep) -> PauseStatusOut:
    return await service.resume(db, redis, user)

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.redis.session import RedisDep
from app.modules.auth.service import CurrentUser
from app.modules.quota import service
from app.modules.quota.schemas import AudioQuotaOut

router = APIRouter(prefix="/quota", tags=["quota"])

Db = Annotated[AsyncSession, Depends(get_session)]


@router.get(
    "/audio",
    summary="Dynamic audio quota",
    description="Dynamic audio left in the current cycle (BR-008): VIP 10 per local day, Free 10 per week "
    "from the sign-up weekday, paused 0; plus promotional credits, spent only after the quota. Catalog audio "
    "never counts (BR-007).",
)
async def audio_quota(user: CurrentUser, db: Db, redis: RedisDep) -> AudioQuotaOut:
    return await service.status(db, redis, user)

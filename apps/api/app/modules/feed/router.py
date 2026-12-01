import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.redis.session import RedisDep
from app.modules.ai_audio.service import ChatDep
from app.modules.billing.service import ActiveUser, ActiveVerifiedUser, entitlement
from app.modules.feed import service
from app.modules.feed.schemas import ExchangeOut, MessageIn, ThreadOut, UsagesOut

router = APIRouter(prefix="/feed", tags=["feed"])

Db = Annotated[AsyncSession, Depends(get_session)]


@router.get(
    "/cards/{card_id}/messages",
    summary="Tutor thread of a card",
    description="The learner's private thread with the AI tutor about one card in their study, oldest first, "
    "last 50 messages. 404 when the card isn't in the learner's study.",
)
async def messages(card_id: uuid.UUID, user: ActiveUser, db: Db) -> ThreadOut:
    return ThreadOut(messages=await service.thread(db, user.id, card_id))


@router.post(
    "/cards/{card_id}/messages",
    status_code=201,
    summary="Ask the tutor about a card",
    description="Verified email only (BR-013). The text passes the prompt guard (422 PROMPT_REJECTED) and "
    "the tutor answers in text. Per-plan limit per local day (429 AI_LIMIT_REACHED, BR-019). When the AI "
    "fails the answer is 503 AI_UNAVAILABLE, nothing is saved and the limit is not used.",
)
async def send(
    card_id: uuid.UUID, body: MessageIn, user: ActiveVerifiedUser, db: Db, redis: RedisDep, chat: ChatDep
) -> ExchangeOut:
    plan = (await entitlement(db, redis, user.id)).plan.value
    return await service.send(db, redis, chat, user.id, plan, user.time_zone, card_id, body.text)


@router.get(
    "/usage",
    summary="AI usage today",
    description="Tutor messages and personal words used today, the plan limits and when they reset (00:00 in "
    "the profile time zone, BR-019).",
)
async def usage(user: ActiveUser, db: Db, redis: RedisDep) -> UsagesOut:
    plan = (await entitlement(db, redis, user.id)).plan.value
    return await service.usage(redis, user.id, plan, user.time_zone)

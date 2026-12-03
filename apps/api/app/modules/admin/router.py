import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.redis.session import RedisDep
from app.modules.admin import service
from app.modules.admin.schemas import (
    ActionsOut,
    AdminUserOut,
    AdminUsersOut,
    ChangelogEditIn,
    ChangelogEntriesOut,
    ChangelogEntryOut,
    ChangelogIn,
    CourtesyEndIn,
    CourtesyIn,
    PromoIn,
    PublishedEntriesOut,
    UsageOverviewOut,
    UserUsageOut,
)
from app.modules.auth.service import AdminUser, CurrentUser
from app.modules.curriculum.service import LanguageCode
from app.modules.decks.service import CardDecisionIn, DecisionIn, QueueOut

router = APIRouter(prefix="/admin", tags=["admin"])
public_router = APIRouter(tags=["admin"])

Db = Annotated[AsyncSession, Depends(get_session)]
Limit = Annotated[int, Query(ge=1, le=100)]
Days = Annotated[int, Query(ge=1, le=90)]


@router.get(
    "/users",
    summary="Search users",
    description="Admin only. Users whose email contains `q` (case-insensitive), or the newest accounts "
    "without it, with plan, status, period end and level per language.",
)
async def find_users(
    _: AdminUser, db: Db, q: Annotated[str | None, Query(max_length=100)] = None, limit: Limit = 50
) -> AdminUsersOut:
    return await service.find_users(db, q, limit)


@router.get(
    "/users/{user_id}",
    summary="Get a user",
    description="Admin only. One user with plan, status, period end and level per language; 404 when "
    "unknown.",
)
async def get_user(user_id: uuid.UUID, _: AdminUser, db: Db) -> AdminUserOut:
    return await service.user(db, user_id)


@router.post(
    "/users/{user_id}/courtesy",
    summary="Grant a VIP courtesy",
    description="Admin only. VIP for `days` more, counted from the end of a running VIP period (BR-012), "
    "with a required reason written to the action log. 409 PLAN_CHANGE_NOT_ALLOWED when the account is "
    "paused or is VIP with no end date.",
)
async def grant_courtesy(
    user_id: uuid.UUID, body: CourtesyIn, admin: AdminUser, db: Db, redis: RedisDep
) -> AdminUserOut:
    return await service.grant_courtesy(db, redis, admin.id, user_id, body.days, body.reason)


@router.post(
    "/users/{user_id}/courtesy/end",
    summary="End VIP now",
    description="Admin only. VIP ends at once and an open pause ends with it (BR-012); the reason goes to "
    "the action log. 409 PLAN_CHANGE_NOT_ALLOWED when the user isn't VIP.",
)
async def end_courtesy(
    user_id: uuid.UUID, body: CourtesyEndIn, admin: AdminUser, db: Db, redis: RedisDep
) -> AdminUserOut:
    return await service.end_courtesy(db, redis, admin.id, user_id, body.reason)


@router.post(
    "/users/{user_id}/promo-credits",
    status_code=204,
    summary="Grant promotional audio credits",
    description="Admin only. Adds dynamic audio credits that are spent only after the quota (BR-008) and "
    "expire after `days`; credits already expired are dropped first. The reason goes to the action log.",
)
async def grant_promo(user_id: uuid.UUID, body: PromoIn, admin: AdminUser, db: Db) -> Response:
    await service.grant_promo(db, admin.id, user_id, body.credits, body.days, body.reason)
    return Response(status_code=204)


@router.get(
    "/users/{user_id}/ai-usage",
    summary="AI usage of a user",
    description="Admin only. AI calls, tokens and cost per feature and per UTC day over the last `days` "
    "days. Counts only: the conversation text never leaves the API.",
)
async def user_usage(user_id: uuid.UUID, _: AdminUser, db: Db, days: Days = 30) -> UserUsageOut:
    return await service.user_usage(db, user_id, days)


@router.get(
    "/ai-usage",
    summary="AI usage overview",
    description="Admin only. AI calls, tokens and cost per plan, and the 20 users with the highest cost, "
    "over the last `days` days. Cost is null when the deployment has no AI price set.",
)
async def usage_overview(_: AdminUser, db: Db, days: Days = 30) -> UsageOverviewOut:
    return await service.usage_overview(db, days)


@router.get(
    "/actions",
    summary="Admin action log",
    description="Admin only. Courtesies and changelog changes, newest first; pass the oldest `created_at` "
    "seen as `before` to load more.",
)
async def actions(_: AdminUser, db: Db, limit: Limit = 50, before: datetime | None = None) -> ActionsOut:
    return await service.actions(db, limit, before)


@router.get(
    "/changelog",
    summary="List changelog entries",
    description="Admin only. Every entry, drafts included, newest first.",
)
async def changelog(_: AdminUser, db: Db) -> ChangelogEntriesOut:
    return await service.changelog(db)


@router.post(
    "/changelog",
    status_code=201,
    summary="Write a changelog entry",
    description="Admin only. Saves a draft; learners see it only after it is published. Plain text.",
)
async def create_entry(body: ChangelogIn, admin: AdminUser, db: Db) -> ChangelogEntryOut:
    return await service.create_entry(db, admin.id, body)


@router.patch(
    "/changelog/{entry_id}",
    summary="Edit a changelog entry",
    description="Admin only. Changes the title or the body; 404 when unknown.",
)
async def edit_entry(
    entry_id: uuid.UUID, body: ChangelogEditIn, admin: AdminUser, db: Db
) -> ChangelogEntryOut:
    return await service.edit_entry(db, admin.id, entry_id, body)


@router.post(
    "/changelog/{entry_id}/publish",
    summary="Publish a changelog entry",
    description="Admin only. Shows the entry to learners; publishing again keeps the first date.",
)
async def publish_entry(entry_id: uuid.UUID, admin: AdminUser, db: Db) -> ChangelogEntryOut:
    return await service.publish_entry(db, admin.id, entry_id)


@router.delete(
    "/changelog/{entry_id}",
    status_code=204,
    summary="Delete a changelog entry",
    description="Admin only. Removes the entry, published or not; 404 when unknown.",
)
async def delete_entry(entry_id: uuid.UUID, admin: AdminUser, db: Db) -> Response:
    await service.delete_entry(db, admin.id, entry_id)
    return Response(status_code=204)


@public_router.get(
    "/changelog",
    summary="What's new",
    description="Any signed-in user, paused accounts too. The last 20 published changelog entries, newest "
    "first.",
)
async def published(_: CurrentUser, db: Db) -> PublishedEntriesOut:
    return await service.published(db)


@router.get(
    "/decks/queue",
    summary="Public deck queue",
    description="Admin only. Public deck cards the AI review flagged or sampled (BR-017) and blocked "
    "cards or decks whose author appealed (BR-018), oldest first, with the author id, the review and its "
    "'I disagree'. Each item carries a `version` to send back with the decision.",
)
async def deck_queue(
    _: AdminUser, db: Db, language: LanguageCode | None = None, limit: Limit = 50
) -> QueueOut:
    return await service.deck_queue(db, language, limit)


@router.post(
    "/decks/cards/{card_id}/decision",
    status_code=204,
    summary="Rule on a queued card",
    description="Admin only. Lists the card (`approve`), optionally with the admin's `edit` of its text, or "
    "blocks it with a category the author sees, who can't appeal it then. The reason goes to the action log. "
    "409 when the card left the queue or changed after `version`.",
)
async def decide_deck_card(card_id: uuid.UUID, body: CardDecisionIn, admin: AdminUser, db: Db) -> Response:
    await service.decide_deck_card(db, admin.id, card_id, body)
    return Response(status_code=204)


@router.post(
    "/decks/{deck_id}/decision",
    status_code=204,
    summary="Rule on an appealed deck",
    description="Admin only. Lists or keeps blocking the title and description of a deck whose author "
    "appealed; same rules as the card decision.",
)
async def decide_deck(deck_id: uuid.UUID, body: DecisionIn, admin: AdminUser, db: Db) -> Response:
    await service.decide_deck(db, admin.id, deck_id, body)
    return Response(status_code=204)

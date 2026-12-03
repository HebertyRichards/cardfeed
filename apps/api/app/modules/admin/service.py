"""Admin console (step 3.4): user search, plan courtesy, AI usage and cost, the action log and the changelog.

Reads other modules only through their services (ADR 0002). Every change is logged in `admin_actions` in the
same transaction as the change itself, so a refused change leaves no log row and a logged one always happened.
"""

import uuid
from datetime import datetime, timedelta

from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import utcnow
from app.core.error_codes import ErrorCode
from app.core.errors import AppError
from app.modules.admin.models import ActionKind, AdminAction, ChangelogEntry
from app.modules.admin.schemas import (
    ActionOut,
    ActionsOut,
    AdminUserOut,
    AdminUsersOut,
    ChangelogEditIn,
    ChangelogEntriesOut,
    ChangelogEntryOut,
    ChangelogIn,
    DayUsageOut,
    FeatureUsageOut,
    LevelOut,
    PlanUsageOut,
    PublishedEntriesOut,
    PublishedEntryOut,
    TopUserOut,
    UsageOverviewOut,
    UserUsageOut,
)
from app.modules.ai_audio import service as ai
from app.modules.auth import service as auth
from app.modules.billing import service as billing
from app.modules.decks import service as decks
from app.modules.quota import service as quota
from app.modules.srs import service as srs

TOP_USERS = 20
PUBLISHED_ENTRIES = 20


async def _users_out(db: AsyncSession, users: list[auth.User]) -> list[AdminUserOut]:
    ids = [user.id for user in users]
    plans = await billing.subscriptions(db, ids)
    levels = await srs.levels_of(db, ids)
    return [
        AdminUserOut(
            id=user.id,
            email=user.email,
            role=user.role.value,
            email_verified=user.email_verified_at is not None,
            created_at=user.created_at,
            plan=plans[user.id].plan.value,
            status=plans[user.id].status.value,
            current_period_end=plans[user.id].current_period_end,
            levels=[LevelOut(language=language, level=level) for language, level in levels[user.id]],
        )
        for user in users
    ]


async def find_users(db: AsyncSession, query: str | None, limit: int) -> AdminUsersOut:
    return AdminUsersOut(users=await _users_out(db, await auth.find_users(db, query, limit)))


async def user(db: AsyncSession, user_id: uuid.UUID) -> AdminUserOut:
    (found,) = await _users_out(db, [await auth.get_user(db, user_id)])
    return found


def _log(
    db: AsyncSession,
    admin_id: uuid.UUID,
    action: ActionKind,
    *,
    target_user_id: uuid.UUID | None = None,
    target_entry_id: uuid.UUID | None = None,
    target_content_id: uuid.UUID | None = None,
    reason: str | None = None,
) -> AdminAction:
    entry = AdminAction(
        admin_id=admin_id,
        action=action,
        target_user_id=target_user_id,
        target_entry_id=target_entry_id,
        target_content_id=target_content_id,
        reason=reason,
        created_at=utcnow(),
    )
    db.add(entry)
    return entry


async def grant_courtesy(
    db: AsyncSession, redis: Redis, admin_id: uuid.UUID, user_id: uuid.UUID, days: int, reason: str
) -> AdminUserOut:
    await auth.get_user(db, user_id)
    action = _log(db, admin_id, ActionKind.courtesy_granted, target_user_id=user_id, reason=reason)

    def set_until(until: datetime) -> None:
        action.until = until

    await billing.grant_courtesy(db, redis, user_id, days, set_until)
    return await user(db, user_id)


async def end_courtesy(
    db: AsyncSession, redis: Redis, admin_id: uuid.UUID, user_id: uuid.UUID, reason: str
) -> AdminUserOut:
    await auth.get_user(db, user_id)
    _log(db, admin_id, ActionKind.courtesy_ended, target_user_id=user_id, reason=reason)
    await billing.revoke(db, redis, user_id)
    return await user(db, user_id)


async def grant_promo(
    db: AsyncSession, admin_id: uuid.UUID, user_id: uuid.UUID, credits: int, days: int, reason: str
) -> None:
    await auth.get_user(db, user_id)
    until = utcnow() + timedelta(days=days)
    action = _log(db, admin_id, ActionKind.promo_granted, target_user_id=user_id, reason=reason)
    action.until = until
    await quota.grant_promo(db, user_id, credits, until)
    await db.commit()


def _usd(micro: int | None) -> float | None:
    return None if micro is None else micro / 1_000_000


def _usage(usage: ai.Usage) -> dict[str, int | float | None]:
    return {
        "calls": usage.calls,
        "input_tokens": usage.input_tokens,
        "output_tokens": usage.output_tokens,
        "cost_usd": _usd(usage.cost_micro_usd),
    }


async def user_usage(db: AsyncSession, user_id: uuid.UUID, days: int) -> UserUsageOut:
    await auth.get_user(db, user_id)
    since = utcnow() - timedelta(days=days)
    features = await ai.usage_by_feature(db, user_id, since)
    daily = await ai.usage_by_day(db, user_id, since)
    return UserUsageOut(
        days=days,
        by_feature=[
            FeatureUsageOut(feature=feature.value, **_usage(usage))
            for feature, usage in sorted(features.items())
        ],
        by_day=[DayUsageOut(day=day, calls=calls, cost_usd=_usd(cost)) for day, calls, cost in daily],
    )


async def usage_overview(db: AsyncSession, days: int) -> UsageOverviewOut:
    since = utcnow() - timedelta(days=days)
    plans = await ai.usage_by_plan(db, since)
    top = await ai.top_users(db, since, TOP_USERS)
    ids = [user_id for user_id, _ in top]
    people = await auth.contacts(db, ids)
    current = await billing.subscriptions(db, ids)
    return UsageOverviewOut(
        days=days,
        by_plan=[PlanUsageOut(plan=plan, **_usage(usage)) for plan, usage in sorted(plans.items())],
        top_users=[
            TopUserOut(
                user_id=user_id,
                email=people[user_id][0] if user_id in people else "",
                plan=current[user_id].plan.value,
                **_usage(usage),
            )
            for user_id, usage in top
        ],
    )


async def actions(db: AsyncSession, limit: int, before: datetime | None) -> ActionsOut:
    query = select(AdminAction).order_by(AdminAction.created_at.desc(), AdminAction.id).limit(limit)
    if before is not None:
        query = query.where(AdminAction.created_at < before)
    rows = list((await db.scalars(query)).all())
    ids = {row.admin_id for row in rows} | {row.target_user_id for row in rows if row.target_user_id}
    people = await auth.contacts(db, list(ids))

    def email(user_id: uuid.UUID | None) -> str | None:
        return people[user_id][0] if user_id is not None and user_id in people else None

    return ActionsOut(
        actions=[
            ActionOut(
                id=row.id,
                created_at=row.created_at,
                admin_email=email(row.admin_id) or "",
                action=row.action.value,
                target_email=email(row.target_user_id),
                target_content_id=row.target_content_id,
                reason=row.reason,
                until=row.until,
            )
            for row in rows
        ]
    )


async def changelog(db: AsyncSession) -> ChangelogEntriesOut:
    rows = await db.scalars(
        select(ChangelogEntry).order_by(ChangelogEntry.created_at.desc(), ChangelogEntry.id)
    )
    return ChangelogEntriesOut(entries=[ChangelogEntryOut.model_validate(row) for row in rows])


async def _entry(db: AsyncSession, entry_id: uuid.UUID) -> ChangelogEntry:
    entry = await db.get(ChangelogEntry, entry_id, with_for_update=True)
    if entry is None:
        raise AppError(ErrorCode.NOT_FOUND)
    return entry


async def create_entry(db: AsyncSession, admin_id: uuid.UUID, body: ChangelogIn) -> ChangelogEntryOut:
    now = utcnow()
    entry = ChangelogEntry(id=uuid.uuid4(), title=body.title, body=body.body, created_at=now, updated_at=now)
    db.add(entry)
    _log(db, admin_id, ActionKind.changelog_created, target_entry_id=entry.id)
    await db.commit()
    return ChangelogEntryOut.model_validate(entry)


async def edit_entry(
    db: AsyncSession, admin_id: uuid.UUID, entry_id: uuid.UUID, body: ChangelogEditIn
) -> ChangelogEntryOut:
    entry = await _entry(db, entry_id)
    if body.title is not None:
        entry.title = body.title
    if body.body is not None:
        entry.body = body.body
    entry.updated_at = utcnow()
    _log(db, admin_id, ActionKind.changelog_edited, target_entry_id=entry.id)
    await db.commit()
    return ChangelogEntryOut.model_validate(entry)


async def publish_entry(db: AsyncSession, admin_id: uuid.UUID, entry_id: uuid.UUID) -> ChangelogEntryOut:
    entry = await _entry(db, entry_id)
    if entry.published_at is None:
        entry.published_at = entry.updated_at = utcnow()
        _log(db, admin_id, ActionKind.changelog_published, target_entry_id=entry.id)
    await db.commit()
    return ChangelogEntryOut.model_validate(entry)


async def delete_entry(db: AsyncSession, admin_id: uuid.UUID, entry_id: uuid.UUID) -> None:
    entry = await _entry(db, entry_id)
    await db.delete(entry)
    _log(db, admin_id, ActionKind.changelog_deleted, target_entry_id=entry_id)
    await db.commit()


async def published(db: AsyncSession) -> PublishedEntriesOut:
    rows = await db.scalars(
        select(ChangelogEntry)
        .where(ChangelogEntry.published_at.is_not(None))
        .order_by(ChangelogEntry.published_at.desc(), ChangelogEntry.id)
        .limit(PUBLISHED_ENTRIES)
    )
    return PublishedEntriesOut(entries=[PublishedEntryOut.model_validate(row) for row in rows])


async def deck_queue(db: AsyncSession, language: str | None, limit: int) -> decks.QueueOut:
    return await decks.admin_queue(db, language, limit)


async def decide_deck_card(
    db: AsyncSession, admin_id: uuid.UUID, card_id: uuid.UUID, body: decks.CardDecisionIn
) -> None:
    author = await decks.decide_card(db, card_id, body)
    kind = ActionKind.deck_card_listed if body.approve else ActionKind.deck_card_blocked
    _log(db, admin_id, kind, target_user_id=author, target_content_id=card_id, reason=body.reason)
    await db.commit()


async def decide_deck(
    db: AsyncSession, admin_id: uuid.UUID, deck_id: uuid.UUID, body: decks.DecisionIn
) -> None:
    author = await decks.decide_deck(db, deck_id, body)
    kind = ActionKind.deck_listed if body.approve else ActionKind.deck_blocked
    _log(db, admin_id, kind, target_user_id=author, target_content_id=deck_id, reason=body.reason)
    await db.commit()

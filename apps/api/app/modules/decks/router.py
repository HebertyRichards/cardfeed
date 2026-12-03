import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.redis.session import RedisDep
from app.modules.ai_audio.service import ChatDep
from app.modules.billing.service import ActiveUser, ActiveVerifiedUser, entitlement
from app.modules.curriculum.service import LanguageCode
from app.modules.decks import service
from app.modules.decks.schemas import (
    CardIn,
    CardPatchIn,
    DeckCardOut,
    DeckCardsOut,
    DeckIn,
    DeckOut,
    DeckPatchIn,
    DecksOut,
    PublicCardsOut,
    PublicDecksOut,
    PublishOut,
)
from app.modules.moderation.service import ModeratorDep
from app.modules.srs.service import forget

router = APIRouter(prefix="/decks", tags=["decks"])

Db = Annotated[AsyncSession, Depends(get_session)]


async def _author(user: ActiveVerifiedUser, db: Db, redis: RedisDep) -> service.Author:
    plan = (await entitlement(db, redis, user.id)).plan.value
    return service.Author(user.id, plan, user.time_zone)


def _checks(moderator: ModeratorDep, chat: ChatDep, redis: RedisDep) -> service.Checks:
    return service.Checks(moderator, chat, redis)


Author = Annotated[service.Author, Depends(_author)]
Checks = Annotated[service.Checks, Depends(_checks)]


@router.get(
    "/public/{language}",
    summary="Public decks",
    description="Public decks in this language whose title, description and at least one card passed "
    "moderation (BR-018), newest change first, at most 50. `q` searches the title and the description as "
    "plain text. No author data is returned.",
)
async def public_decks(
    language: LanguageCode,
    user: ActiveUser,
    db: Db,
    q: Annotated[str | None, Query(max_length=80)] = None,
) -> PublicDecksOut:
    return PublicDecksOut(decks=await service.public_decks(db, language, q))


@router.get(
    "/public/{deck_id}/cards",
    summary="Cards of a public deck",
    description="Only the cards that passed every check; hidden, pending or blocked cards and private decks "
    "answer as if they didn't exist (404).",
)
async def public_cards(deck_id: uuid.UUID, user: ActiveUser, db: Db) -> PublicCardsOut:
    return await service.public_cards(db, deck_id)


@router.post(
    "/public/{deck_id}/copy",
    status_code=201,
    summary="Copy a public deck",
    description="Copies the listed cards into a new private deck of this learner, which counts toward the "
    "plan's deck limit (409 DECK_LIMIT_REACHED). The copy is independent: later edits or blocks of the "
    "original never change it.",
)
async def copy_deck(deck_id: uuid.UUID, user: ActiveVerifiedUser, db: Db, redis: RedisDep) -> DeckOut:
    plan = (await entitlement(db, redis, user.id)).plan.value
    return await service.copy_deck(db, user.id, plan, deck_id)


@router.get(
    "/{language}",
    summary="My decks",
    description="The learner's own decks in this language: the saved-words deck (kind `words`) and the "
    "custom decks, with their card count. Only the owner ever sees a deck (BR-016).",
)
async def decks(language: LanguageCode, user: ActiveUser, db: Db) -> DecksOut:
    return DecksOut(decks=await service.decks(db, user.id, language))


@router.post(
    "/{language}",
    status_code=201,
    summary="Create a deck",
    description="Verified email only (BR-013). A private custom deck; its cards join the daily new cards "
    "while it is active, at most 2 a day while the official level has cards left (BR-002). Per-plan deck "
    "limit (409 DECK_LIMIT_REACHED); title and description without links or markup (422 CARD_CHECK_FAILED).",
)
async def create_deck(
    language: LanguageCode, body: DeckIn, user: ActiveVerifiedUser, db: Db, redis: RedisDep
) -> DeckOut:
    plan = (await entitlement(db, redis, user.id)).plan.value
    return await service.create_deck(db, user.id, plan, language, body)


@router.patch(
    "/{deck_id}",
    summary="Edit a deck",
    description="Title, description and whether its cards join the daily new cards (`active`). The "
    "saved-words deck only takes `active` (409 DECK_LOCKED). Another learner's deck answers 404.",
)
async def update_deck(
    deck_id: uuid.UUID, body: DeckPatchIn, author: Author, db: Db, checks: Checks
) -> DeckOut:
    return await service.update_deck(db, checks, author, deck_id, body)


@router.delete(
    "/{deck_id}",
    status_code=204,
    summary="Delete a deck",
    description="Deletes a custom deck, its cards and their study state. The saved-words deck can't be "
    "deleted (409 DECK_LOCKED); delete its words one by one instead.",
)
async def delete_deck(deck_id: uuid.UUID, user: ActiveUser, db: Db) -> Response:
    await service.delete_deck(db, user.id, deck_id, forget)
    return Response(status_code=204)


@router.get(
    "/{deck_id}/cards",
    summary="Cards of a deck",
    description="The cards of one of the learner's decks in deck order, at most 200; 404 for any other deck.",
)
async def deck_cards(deck_id: uuid.UUID, user: ActiveUser, db: Db) -> DeckCardsOut:
    return DeckCardsOut(cards=await service.deck_cards(db, user.id, deck_id))


@router.post(
    "/{deck_id}/cards",
    status_code=201,
    summary="Add a card",
    description="Adds a card with its declared register and variety (BR-017). Server checks: the example "
    "contains the word, no links or markup (422 CARD_CHECK_FAILED), the prompt guard (422 PROMPT_REJECTED). "
    "409 CARD_EXISTS for a word already in the deck, 409 DECK_FULL past 200 cards, 409 DECK_LOCKED on the "
    "saved-words deck.",
)
async def add_card(deck_id: uuid.UUID, body: CardIn, author: Author, db: Db, checks: Checks) -> DeckCardOut:
    return await service.add_card(db, checks, author, deck_id, body)


@router.patch(
    "/cards/{card_id}",
    summary="Edit a card",
    description="Changes the given fields of a custom deck card and runs the server checks again. 404 for "
    "another learner's card; 409 DECK_LOCKED for a saved word.",
)
async def update_card(
    card_id: uuid.UUID, body: CardPatchIn, author: Author, db: Db, checks: Checks
) -> DeckCardOut:
    return await service.update_card(db, checks, author, card_id, body)


@router.delete(
    "/cards/{card_id}",
    status_code=204,
    summary="Delete a card",
    description="Deletes a custom deck card and its study state in one transaction; 404 for any other card.",
)
async def delete_card(card_id: uuid.UUID, user: ActiveUser, db: Db) -> Response:
    await service.delete_card(db, user.id, card_id, forget)
    return Response(status_code=204)


@router.post(
    "/{deck_id}/publish",
    summary="Publish a deck",
    description="Makes a custom deck public (409 DECK_EMPTY without cards) and runs moderation on its title, "
    "description and up to 25 pending cards (BR-018). A text shows to others only once it passes; a provider "
    "failure leaves it `pending`, and calling this again checks the next batch and retries those. Editing a "
    "public deck or card checks the changed text again.",
)
async def publish(deck_id: uuid.UUID, author: Author, db: Db, checks: Checks) -> PublishOut:
    return await service.publish(db, checks, author, deck_id)


@router.post(
    "/{deck_id}/unpublish",
    summary="Make a deck private",
    description="Hides the deck from everyone else at once and clears its moderation states.",
)
async def unpublish(deck_id: uuid.UUID, user: ActiveUser, db: Db) -> DeckOut:
    return await service.unpublish(db, user.id, deck_id)


@router.post(
    "/{deck_id}/appeal",
    status_code=204,
    summary="Appeal a blocked deck",
    description="Sends the blocked title and description to the admin queue, once per text (409 "
    "APPEAL_NOT_ALLOWED otherwise).",
)
async def appeal_deck(deck_id: uuid.UUID, user: ActiveVerifiedUser, db: Db) -> Response:
    await service.appeal_deck(db, user.id, deck_id)
    return Response(status_code=204)


@router.post(
    "/cards/{card_id}/appeal",
    status_code=204,
    summary="Appeal a blocked card",
    description="Sends a blocked card of a public deck to the admin queue, once per text (409 "
    "APPEAL_NOT_ALLOWED otherwise).",
)
async def appeal_card(card_id: uuid.UUID, user: ActiveVerifiedUser, db: Db) -> Response:
    await service.appeal_card(db, user.id, card_id)
    return Response(status_code=204)


@router.post(
    "/cards/{card_id}/dispute",
    summary="Disagree with the AI review",
    description="Marks the learner's disagreement with the AI review of their card (ADR 0012); 409 when the "
    "card has no review. It changes nothing by itself: a flagged public card still waits for an admin.",
)
async def dispute(card_id: uuid.UUID, user: ActiveVerifiedUser, db: Db) -> DeckCardOut:
    return await service.dispute(db, user.id, card_id)

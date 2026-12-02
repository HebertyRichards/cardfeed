import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.redis.session import RedisDep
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
)
from app.modules.srs.service import forget

router = APIRouter(prefix="/decks", tags=["decks"])

Db = Annotated[AsyncSession, Depends(get_session)]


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
async def update_deck(deck_id: uuid.UUID, body: DeckPatchIn, user: ActiveVerifiedUser, db: Db) -> DeckOut:
    return await service.update_deck(db, user.id, deck_id, body)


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
async def add_card(deck_id: uuid.UUID, body: CardIn, user: ActiveVerifiedUser, db: Db) -> DeckCardOut:
    return await service.add_card(db, user.id, deck_id, body)


@router.patch(
    "/cards/{card_id}",
    summary="Edit a card",
    description="Changes the given fields of a custom deck card and runs the server checks again. 404 for "
    "another learner's card; 409 DECK_LOCKED for a saved word.",
)
async def update_card(card_id: uuid.UUID, body: CardPatchIn, user: ActiveVerifiedUser, db: Db) -> DeckCardOut:
    return await service.update_card(db, user.id, card_id, body)


@router.delete(
    "/cards/{card_id}",
    status_code=204,
    summary="Delete a card",
    description="Deletes a custom deck card and its study state in one transaction; 404 for any other card.",
)
async def delete_card(card_id: uuid.UUID, user: ActiveUser, db: Db) -> Response:
    await service.delete_card(db, user.id, card_id, forget)
    return Response(status_code=204)

"""AI review of deck cards by declared register (BR-017, ADR 0012)."""

import json
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

import app.modules.decks.review
import app.modules.decks.service
from app.modules.ai_audio.models import AIFeature, AIUsage
from app.modules.curriculum.models import Level
from tests.test_curriculum import add_published, run_db
from tests.test_decks import ReviewChat, card, clock, new_deck, reviewer, use_reviewer  # noqa: F401  # fixtures pytest finds by name
from tests.test_feed import learner
from tests.test_moderation import FakeModerator, use_moderator


def says(verdict: str, register: str | None = None, **extra: Any) -> Any:
    def answer(c: dict[str, Any]) -> str:
        return json.dumps({"verdict": verdict, "register": register or c["register"], **extra})

    return answer


def add(api: TestClient, headers: dict[str, str], deck_id: str, word: str = "gonna", **changes: Any) -> Any:
    return api.post(f"/decks/{deck_id}/cards", json=card(word, **changes), headers=headers)


def public_deck(api: TestClient, headers: dict[str, str]) -> str:
    use_moderator(api, FakeModerator())
    deck = new_deck(api, headers)
    add(api, headers, deck["deck_id"], "seed")
    api.post(f"/decks/{deck['deck_id']}/publish", headers=headers)
    deck_id: str = deck["deck_id"]
    return deck_id


def test_a_private_card_gets_advice_and_is_saved_anyway(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    headers = learner(api, db_url)
    chat = use_reviewer(api, says("likely_error", suggestion="I'm going to call you later.", reason="formal"))
    deck = new_deck(api, headers)
    saved = add(api, headers, deck["deck_id"])
    assert saved.status_code == 201
    body = saved.json()
    assert (body["review_verdict"], body["review_suggestion"]) == (
        "likely_error",
        "I'm going to call you later.",
    )
    assert body["public_state"] is None
    assert chat.cards[0] == {
        "front": "gonna",
        "back": "vou",
        "example": "I'm gonna call you later.",
        "example_back": "Vou te ligar mais tarde.",
        "usage_note": None,
        "register": "informal",
        "variety": "en-US",
    }


@pytest.mark.parametrize(
    "reply", [None, "not json", json.dumps({"verdict": "ok", "reason": "see https://x.io"})]
)
def test_no_usable_review_leaves_a_private_card_without_advice(
    api: TestClient, db_url: str, reply: str | None
) -> None:
    add_published(db_url, Level.A1, 6)
    headers = learner(api, db_url)
    use_reviewer(api, lambda _: reply)
    deck = new_deck(api, headers)
    body = add(api, headers, deck["deck_id"]).json()
    assert body["review_verdict"] is None


@pytest.mark.parametrize(
    ("answer", "state"),
    [
        (says("ok"), "listed"),
        (says("likely_error"), "flagged"),
        (says("unsure"), "flagged"),
        (says("ok", register="formal"), "flagged"),
        (lambda _: None, "pending"),
    ],
)
def test_a_public_card_shows_only_with_a_clean_review(
    api: TestClient, db_url: str, answer: Any, state: str
) -> None:
    add_published(db_url, Level.A1, 6)
    headers = learner(api, db_url)
    deck_id = public_deck(api, headers)
    use_reviewer(api, answer)
    body = add(api, headers, deck_id).json()
    assert body["public_state"] == state
    bia = learner(api, db_url, "bia@example.com")
    shown = api.get(f"/decks/public/{deck_id}/cards", headers=bia).json()["cards"]
    assert ("gonna" in [c["front"] for c in shown]) is (state == "listed")


def test_a_sample_of_clean_public_cards_goes_to_an_admin(
    api: TestClient, db_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    add_published(db_url, Level.A1, 6)
    headers = learner(api, db_url)
    deck_id = public_deck(api, headers)
    monkeypatch.setattr(app.modules.decks.service, "SAMPLE_RATE", 1.0)
    assert add(api, headers, deck_id).json()["public_state"] == "flagged"


def test_the_same_card_is_reviewed_once(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    headers = learner(api, db_url)
    chat = use_reviewer(api)
    first, second = new_deck(api, headers, "One"), new_deck(api, headers, "Two")
    add(api, headers, first["deck_id"])
    body = add(api, headers, second["deck_id"]).json()
    assert (len(chat.cards), body["review_verdict"]) == (1, "ok")


def test_reviews_per_day_follow_the_plan(
    api: TestClient, db_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    add_published(db_url, Level.A1, 6)
    monkeypatch.setattr(app.modules.decks.review, "REVIEWS_PER_DAY", {"free": 2, "vip": 2})
    headers = learner(api, db_url)
    chat = use_reviewer(api)
    deck = new_deck(api, headers)
    verdicts = [
        add(api, headers, deck["deck_id"], w).json()["review_verdict"] for w in ("one", "two", "three")
    ]
    assert (verdicts, len(chat.cards)) == (["ok", "ok", None], 2)

    async def logged(db: Any) -> int:
        return await db.scalar(select(func.count()).where(AIUsage.feature == AIFeature.deck_review)) or 0

    assert run_db(db_url, logged) == 2


def test_the_author_can_disagree_with_a_review(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    headers = learner(api, db_url)
    use_reviewer(api, says("likely_error"))
    deck = new_deck(api, headers)
    saved = add(api, headers, deck["deck_id"]).json()
    disputed = api.post(f"/decks/cards/{saved['card_id']}/dispute", headers=headers)
    assert disputed.json()["review_disputed"] is True
    use_reviewer(api, lambda _: None)
    plain = add(api, headers, deck["deck_id"], "ain't").json()
    assert api.post(f"/decks/cards/{plain['card_id']}/dispute", headers=headers).status_code == 409
    bia = learner(api, db_url, "bia@example.com")
    assert api.post(f"/decks/cards/{saved['card_id']}/dispute", headers=bia).status_code == 404


def test_editing_a_card_reviews_the_new_text(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    headers = learner(api, db_url)
    use_reviewer(api, says("likely_error"))
    deck = new_deck(api, headers)
    saved = add(api, headers, deck["deck_id"]).json()
    use_reviewer(api)
    edited = api.patch(f"/decks/cards/{saved['card_id']}", json={"back": "vou mesmo"}, headers=headers).json()
    assert (edited["review_verdict"], edited["review_disputed"]) == ("ok", False)

"""Public decks behind moderation (BR-016, BR-018, ADR 0013)."""

import asyncio
from collections.abc import Awaitable, Callable, Sequence
from typing import Any, cast

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update
from sqlalchemy.ext.asyncio import create_async_engine

import app.modules.moderation.service
from app.modules.curriculum.models import Level
from app.modules.decks.models import DeckCard
from app.modules.moderation.service import Category, Moderator, Outcome, get_moderator, has_contact, parse
from tests.test_curriculum import add_published
from tests.test_decks import card, clock, fill, new_deck, reviewer  # noqa: F401 (autouse fixtures)
from tests.test_feed import learner

PUBLIC = "/decks/public/en-US"


class FakeModerator:
    """Allows everything unless `verdict` says otherwise; `during` runs while the check is in flight."""

    def __init__(self, verdict: Callable[[str], Outcome | None] | None = None) -> None:
        self.verdict = verdict or (lambda _: Outcome(True))
        self.texts: list[str] = []
        self.during: Callable[[], Awaitable[None]] | None = None

    async def check_all(self, texts: Sequence[str]) -> list[Outcome | None]:
        self.texts += texts
        if self.during:
            await self.during()
        return [self.verdict(text) for text in texts]


def use_moderator(api: TestClient, moderator: Any) -> Any:
    api.app.dependency_overrides[get_moderator] = lambda: moderator  # type: ignore[attr-defined]  # TestClient.app is typed as a bare ASGI app
    return moderator


def published(api: TestClient, headers: dict[str, str], cards: int = 2) -> dict[str, Any]:
    deck = new_deck(api, headers)
    fill(api, headers, deck["deck_id"], cards)
    resp = api.post(f"/decks/{deck['deck_id']}/publish", headers=headers)
    assert resp.status_code == 200, resp.text
    body: dict[str, Any] = resp.json()
    return body


@pytest.mark.parametrize(
    ("answer", "outcome"),
    [
        ("safe", Outcome(True)),
        ("unsafe\nS10", Outcome(False, Category.hate)),
        ("unsafe\nS1,S10", Outcome(False, Category.threat)),
        ("unsafe", Outcome(False, Category.other)),
        ("unsafe\nS99", Outcome(False, Category.other)),
        ("I think it is fine", None),
        ("", None),
        (None, None),
    ],
)
def test_classifier_answers_map_to_categories(answer: str | None, outcome: Outcome | None) -> None:
    assert parse(answer) == outcome


@pytest.mark.parametrize(
    ("text", "contact"),
    [
        ("write me at ana@example.com", True),
        ("call +55 11 91234-5678", True),
        ("the 1990-2000 decade", False),
        ("I'm gonna call you later", False),
    ],
)
def test_contact_details_are_personal_data(text: str, contact: bool) -> None:
    assert has_contact(text) is contact


def test_a_provider_that_does_not_answer_in_time_leaves_the_text_pending(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class Silent:
        async def complete(self, *_: Any) -> str:
            await asyncio.sleep(1)
            return "safe"

    monkeypatch.setattr(app.modules.moderation.service, "CHECK_TIMEOUT_SECONDS", 0.01)
    assert asyncio.run(Moderator(cast(Any, Silent()), configured=True).check("hello")) is None


def test_without_a_moderation_model_nothing_goes_public(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    ana = learner(api, db_url)
    body = published(api, ana)
    assert (body["deck"]["visibility"], body["deck"]["public_state"]) == ("public", "pending")
    assert (body["listed"], body["pending"]) == (0, 2)
    bia = learner(api, db_url, "bia@example.com")
    assert api.get(PUBLIC, headers=bia).json()["decks"] == []
    assert api.get(f"/decks/public/{body['deck']['deck_id']}/cards", headers=bia).status_code == 404


def test_checked_texts_are_listed_and_searchable(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    moderator = use_moderator(api, FakeModerator())
    ana = learner(api, db_url)
    body = published(api, ana)
    assert (body["deck"]["public_state"], body["listed"], body["pending"]) == ("listed", 2, 0)
    assert "ana@example.com" not in "".join(moderator.texts)

    bia = learner(api, db_url, "bia@example.com")
    found = api.get(PUBLIC, params={"q": "SLANG"}, headers=bia).json()["decks"]
    assert [(d["title"], d["card_count"]) for d in found] == [("Series slang", 2)]
    assert "owner_id" not in str(found)
    assert api.get(PUBLIC, params={"q": "100%_"}, headers=bia).json()["decks"] == []
    cards = api.get(f"/decks/public/{found[0]['deck_id']}/cards", headers=bia).json()["cards"]
    assert [(c["front"], c["register"]) for c in cards] == [("worda", "informal"), ("wordb", "informal")]


def test_a_blocked_card_stays_hidden_and_can_be_appealed_once(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    use_moderator(
        api, FakeModerator(lambda t: Outcome(False, Category.hate) if "wordb" in t else Outcome(True))
    )
    ana = learner(api, db_url)
    body = published(api, ana)
    assert (body["listed"], body["blocked"]) == (1, 1)
    deck_id = body["deck"]["deck_id"]
    mine = api.get(f"/decks/{deck_id}/cards", headers=ana).json()["cards"]
    blocked = next(c for c in mine if c["public_state"] == "blocked")
    assert blocked["block_category"] == "hate"

    bia = learner(api, db_url, "bia@example.com")
    shown = api.get(f"/decks/public/{deck_id}/cards", headers=bia).json()["cards"]
    assert [c["front"] for c in shown] == ["worda"]
    appeal = f"/decks/cards/{blocked['card_id']}/appeal"
    assert api.post(appeal, headers=bia).status_code == 404
    assert api.post(appeal, headers=ana).status_code == 204
    assert api.post(appeal, headers=ana).json()["error"]["code"] == "APPEAL_NOT_ALLOWED"
    listed = next(c for c in mine if c["public_state"] == "listed")
    second = api.post(f"/decks/cards/{listed['card_id']}/appeal", headers=ana)
    assert second.json()["error"]["code"] == "APPEAL_NOT_ALLOWED"


def test_a_provider_failure_keeps_text_pending_until_a_later_publish(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    down = use_moderator(api, FakeModerator(lambda _: None))
    ana = learner(api, db_url)
    body = published(api, ana)
    assert (body["deck"]["public_state"], body["pending"]) == ("pending", 2)
    assert len(down.texts) == 3
    use_moderator(api, FakeModerator())
    again = api.post(f"/decks/{body['deck']['deck_id']}/publish", headers=ana).json()
    assert (again["deck"]["public_state"], again["listed"], again["pending"]) == ("listed", 2, 0)


def test_a_new_card_is_checked_ahead_of_older_pending_ones(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    ana = learner(api, db_url)
    deck = new_deck(api, ana)
    fill(api, ana, deck["deck_id"], 25)
    use_moderator(api, FakeModerator(lambda _: None))
    assert api.post(f"/decks/{deck['deck_id']}/publish", headers=ana).json()["pending"] == 25
    use_moderator(api, FakeModerator())
    added = api.post(f"/decks/{deck['deck_id']}/cards", json=card("gonna"), headers=ana).json()
    assert added["public_state"] == "listed"


def test_editing_a_public_card_checks_the_new_text(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    use_moderator(
        api, FakeModerator(lambda t: Outcome(False, Category.harassment) if "idiot" in t else Outcome(True))
    )
    ana = learner(api, db_url)
    body = published(api, ana)
    first = api.get(f"/decks/{body['deck']['deck_id']}/cards", headers=ana).json()["cards"][0]
    edited = api.patch(f"/decks/cards/{first['card_id']}", json={"back": "you idiot"}, headers=ana).json()
    assert (edited["public_state"], edited["block_category"]) == ("blocked", "harassment")
    added = api.post(f"/decks/{body['deck']['deck_id']}/cards", json=card("ain't"), headers=ana).json()
    assert added["public_state"] == "listed"


def test_a_verdict_on_old_text_never_lists_an_edit_made_during_the_check(
    api: TestClient, db_url: str
) -> None:
    """The author edits the card while moderation runs; the 'safe' answer was about the old text."""
    add_published(db_url, Level.A1, 6)
    moderator = use_moderator(api, FakeModerator())
    ana = learner(api, db_url)
    deck = new_deck(api, ana)
    target = fill(api, ana, deck["deck_id"], 1)[0]

    async def edit_meanwhile() -> None:
        moderator.during = None
        engine = create_async_engine(db_url)
        async with engine.begin() as conn:
            await conn.execute(
                update(DeckCard).where(DeckCard.front == "worda").values(back="changed meanwhile")
            )
        await engine.dispose()

    moderator.during = edit_meanwhile
    body = api.post(f"/decks/{deck['deck_id']}/publish", headers=ana).json()
    assert (body["listed"], body["pending"]) == (0, 1)
    state = api.get(f"/decks/{deck['deck_id']}/cards", headers=ana).json()["cards"][0]
    assert (state["card_id"], state["public_state"]) == (target["card_id"], "pending")


def test_copies_are_private_and_independent(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    use_moderator(api, FakeModerator())
    ana = learner(api, db_url)
    body = published(api, ana)
    bia = learner(api, db_url, "bia@example.com")
    copy = api.post(f"/decks/public/{body['deck']['deck_id']}/copy", headers=bia)
    assert copy.status_code == 201
    assert (copy.json()["visibility"], copy.json()["card_count"]) == ("private", 2)

    original = api.get(f"/decks/{body['deck']['deck_id']}/cards", headers=ana).json()["cards"][0]
    api.patch(f"/decks/cards/{original['card_id']}", json={"back": "novo"}, headers=ana)
    mine = api.get(f"/decks/{copy.json()['deck_id']}/cards", headers=bia).json()["cards"]
    assert [c["back"] for c in mine] == ["vou", "vou"]
    assert api.get(f"/decks/{copy.json()['deck_id']}/cards", headers=ana).status_code == 404


def test_unpublishing_hides_the_deck_at_once(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    use_moderator(api, FakeModerator())
    ana = learner(api, db_url)
    body = published(api, ana)
    deck_id = body["deck"]["deck_id"]
    hidden = api.post(f"/decks/{deck_id}/unpublish", headers=ana).json()
    assert (hidden["visibility"], hidden["public_state"]) == ("private", None)
    bia = learner(api, db_url, "bia@example.com")
    assert api.get(PUBLIC, headers=bia).json()["decks"] == []
    assert api.post(f"/decks/public/{deck_id}/copy", headers=bia).status_code == 404


def test_an_empty_deck_cannot_be_published(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    ana = learner(api, db_url)
    deck = new_deck(api, ana)
    assert api.post(f"/decks/{deck['deck_id']}/publish", headers=ana).json()["error"]["code"] == "DECK_EMPTY"

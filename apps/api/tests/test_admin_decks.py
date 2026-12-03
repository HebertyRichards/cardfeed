"""Admin queue for public deck cards and appeals (BR-017, BR-018, step 4.7)."""

from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import update

from app.modules.auth.models import Role, User
from app.modules.curriculum.models import Level
from app.modules.moderation.service import Category, Outcome
from tests.test_auth import auth, signup, sync_db
from tests.test_curriculum import add_published
from tests.test_decks import fill, new_deck, reviewer, use_reviewer  # noqa: F401  # fixtures pytest finds by name
from tests.test_feed import learner
from tests.test_moderation import FakeModerator, use_moderator
from tests.test_review import add, public_deck, says

QUEUE = "/admin/decks/queue"


def boss(api: TestClient, db_url: str) -> dict[str, str]:
    email = "admin@example.com"
    token: str = signup(api, email=email, ip=email).json()["session_token"]
    engine = sync_db(db_url)
    with engine.begin() as conn:
        conn.execute(update(User).where(User.email == email).values(role=Role.admin))
    engine.dispose()
    return auth(token)


def queued(api: TestClient, headers: dict[str, str]) -> list[dict[str, Any]]:
    resp = api.get(QUEUE, headers=headers)
    assert resp.status_code == 200, resp.text
    items: list[dict[str, Any]] = resp.json()["items"]
    return items


def decide(api: TestClient, headers: dict[str, str], item: dict[str, Any], **body: Any) -> Any:
    path = "/admin/decks/cards/{}/decision" if item["kind"] == "card" else "/admin/decks/{}/decision"
    payload = {"version": item["version"], "reason": "checked", **body}
    return api.post(path.format(item["id"]), json=payload, headers=headers)


def flagged_card(api: TestClient, db_url: str) -> tuple[dict[str, str], str, dict[str, Any]]:
    add_published(db_url, Level.A1, 6)
    ana = learner(api, db_url)
    deck_id = public_deck(api, ana)
    use_reviewer(api, says("likely_error", suggestion="I'm going to call you later.", reason="formal"))
    card = add(api, ana, deck_id).json()
    assert card["public_state"] == "flagged"
    use_reviewer(api)
    return ana, deck_id, card


def shown(api: TestClient, bia: dict[str, str], deck_id: str) -> list[str]:
    return [c["front"] for c in api.get(f"/decks/public/{deck_id}/cards", headers=bia).json()["cards"]]


def test_the_queue_and_decisions_are_admin_only(api: TestClient, db_url: str) -> None:
    ana, _, card = flagged_card(api, db_url)
    assert api.get(QUEUE, headers=ana).json()["error"]["code"] == "FORBIDDEN"
    item = {"kind": "card", "id": card["card_id"], "version": "2026-01-01T00:00:00Z"}
    assert decide(api, ana, item, approve=True).json()["error"]["code"] == "FORBIDDEN"


def test_an_admin_lists_a_flagged_card_and_the_log_records_it(api: TestClient, db_url: str) -> None:
    _, deck_id, card = flagged_card(api, db_url)
    bia = learner(api, db_url, "bia@example.com")
    admin = boss(api, db_url)
    [item] = queued(api, admin)
    assert (item["kind"], item["id"], item["reason"], item["review_verdict"]) == (
        "card",
        card["card_id"],
        "review",
        "likely_error",
    )
    assert item["review_suggestion"] == "I'm going to call you later."
    assert "gonna" not in shown(api, bia, deck_id)

    assert decide(api, admin, item, approve=True).status_code == 204
    assert "gonna" in shown(api, bia, deck_id)
    assert queued(api, admin) == []
    [action] = api.get("/admin/actions", headers=admin).json()["actions"]
    assert (action["action"], action["target_email"], action["target_content_id"], action["reason"]) == (
        "deck_card_listed",
        "ana@example.com",
        card["card_id"],
        "checked",
    )


def test_an_admin_can_fix_a_card_before_listing_it(api: TestClient, db_url: str) -> None:
    ana, deck_id, _ = flagged_card(api, db_url)
    admin = boss(api, db_url)
    [item] = queued(api, admin)
    refused = decide(api, admin, item, approve=True, edit={"example": "No word here."})
    assert refused.json()["error"]["code"] == "CARD_CHECK_FAILED"
    blocking = decide(api, admin, item, approve=False, edit={"back": "vou"})
    assert blocking.json()["error"]["code"] == "VALIDATION_ERROR"
    nulled = decide(api, admin, item, approve=True, edit={"back": None})
    assert nulled.json()["error"]["code"] == "VALIDATION_ERROR"

    fixed = decide(api, admin, item, approve=True, edit={"example": "I'm gonna call you, ok?"})
    assert fixed.status_code == 204
    [mine] = [
        c for c in api.get(f"/decks/{deck_id}/cards", headers=ana).json()["cards"] if c["front"] == "gonna"
    ]
    assert (mine["example"], mine["public_state"], mine["review_verdict"]) == (
        "I'm gonna call you, ok?",
        "listed",
        None,
    )


def test_a_dropped_card_stays_hidden_and_cannot_be_appealed(api: TestClient, db_url: str) -> None:
    ana, deck_id, card = flagged_card(api, db_url)
    bia = learner(api, db_url, "bia@example.com")
    admin = boss(api, db_url)
    [item] = queued(api, admin)
    assert decide(api, admin, item, approve=False, category="spam").status_code == 204
    mine = next(
        c for c in api.get(f"/decks/{deck_id}/cards", headers=ana).json()["cards"] if c["front"] == "gonna"
    )
    assert (mine["public_state"], mine["block_category"]) == ("blocked", "spam")
    appeal = api.post(f"/decks/cards/{card['card_id']}/appeal", headers=ana)
    assert appeal.json()["error"]["code"] == "APPEAL_NOT_ALLOWED"
    assert "gonna" not in shown(api, bia, deck_id)


def test_an_accepted_appeal_shows_the_text(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    use_moderator(
        api, FakeModerator(lambda t: Outcome(False, Category.hate) if "wordb" in t else Outcome(True))
    )
    ana = learner(api, db_url)
    deck = new_deck(api, ana)
    fill(api, ana, deck["deck_id"], 2)
    api.post(f"/decks/{deck['deck_id']}/publish", headers=ana)
    bia = learner(api, db_url, "bia@example.com")
    admin = boss(api, db_url)
    assert queued(api, admin) == []
    blocked = next(
        c
        for c in api.get(f"/decks/{deck['deck_id']}/cards", headers=ana).json()["cards"]
        if c["front"] == "wordb"
    )
    assert api.post(f"/decks/cards/{blocked['card_id']}/appeal", headers=ana).status_code == 204

    [item] = queued(api, admin)
    assert (item["reason"], item["block_category"]) == ("appeal", "hate")
    assert decide(api, admin, item, approve=True).status_code == 204
    assert shown(api, bia, deck["deck_id"]) == ["worda", "wordb"]


def test_a_rejected_appeal_keeps_the_deck_hidden_and_allows_no_new_appeal(
    api: TestClient, db_url: str
) -> None:
    add_published(db_url, Level.A1, 6)
    use_moderator(
        api, FakeModerator(lambda t: Outcome(False, Category.spam) if "Series" in t else Outcome(True))
    )
    ana = learner(api, db_url)
    deck = new_deck(api, ana)
    fill(api, ana, deck["deck_id"], 1)
    api.post(f"/decks/{deck['deck_id']}/publish", headers=ana)
    assert api.post(f"/decks/{deck['deck_id']}/appeal", headers=ana).status_code == 204
    admin = boss(api, db_url)
    [item] = queued(api, admin)
    assert (item["kind"], item["deck_title"]) == ("deck", "Series slang")

    assert decide(api, admin, item, approve=False).status_code == 204
    assert queued(api, admin) == []
    again = api.post(f"/decks/{deck['deck_id']}/appeal", headers=ana)
    assert again.json()["error"]["code"] == "APPEAL_NOT_ALLOWED"
    same = api.patch(f"/decks/{deck['deck_id']}", json={"title": "Series slang"}, headers=ana)
    assert same.json()["public_state"] == "blocked"
    after_same = api.post(f"/decks/{deck['deck_id']}/appeal", headers=ana)
    assert after_same.json()["error"]["code"] == "APPEAL_NOT_ALLOWED"
    bia = learner(api, db_url, "bia@example.com")
    assert api.get("/decks/public/en-US", headers=bia).json()["decks"] == []
    [action] = api.get("/admin/actions", headers=admin).json()["actions"]
    assert action["action"] == "deck_blocked"


def test_a_decision_on_text_changed_since_the_admin_read_it_is_refused(api: TestClient, db_url: str) -> None:
    ana, _, card = flagged_card(api, db_url)
    admin = boss(api, db_url)
    [item] = queued(api, admin)
    use_reviewer(api, says("unsure"))
    api.patch(f"/decks/cards/{card['card_id']}", json={"back": "vou mesmo"}, headers=ana)
    assert decide(api, admin, item, approve=True).json()["error"]["code"] == "CONFLICT"
    bad_fix = decide(api, admin, item, approve=True, edit={"example": "No word here."})
    assert bad_fix.json()["error"]["code"] == "CONFLICT"
    [fresh] = queued(api, admin)
    assert decide(api, admin, fresh, approve=True).status_code == 204
    assert decide(api, admin, fresh, approve=True).json()["error"]["code"] == "CONFLICT"
    assert len(api.get("/admin/actions", headers=admin).json()["actions"]) == 1


def test_a_decision_stays_while_the_text_stays_the_same(api: TestClient, db_url: str) -> None:
    ana, deck_id, card = flagged_card(api, db_url)
    bia = learner(api, db_url, "bia@example.com")
    admin = boss(api, db_url)
    [item] = queued(api, admin)
    assert decide(api, admin, item, approve=False, category="spam").status_code == 204

    same = api.patch(
        f"/decks/cards/{card['card_id']}", json={"front": "gonna", "back": card["back"]}, headers=ana
    )
    assert (same.json()["public_state"], same.json()["block_category"]) == ("blocked", "spam")
    assert api.post(f"/decks/{deck_id}/unpublish", headers=ana).status_code == 200
    assert api.post(f"/decks/{deck_id}/publish", headers=ana).status_code == 200

    mine = next(
        c for c in api.get(f"/decks/{deck_id}/cards", headers=ana).json()["cards"] if c["front"] == "gonna"
    )
    assert (mine["public_state"], mine["block_category"]) == ("blocked", "spam")
    appeal = api.post(f"/decks/cards/{card['card_id']}/appeal", headers=ana)
    assert appeal.json()["error"]["code"] == "APPEAL_NOT_ALLOWED"
    assert "gonna" not in shown(api, bia, deck_id)
    assert queued(api, admin) == []

    edited = api.patch(f"/decks/cards/{card['card_id']}", json={"back": "vou mesmo"}, headers=ana).json()
    assert edited["public_state"] == "listed"  # new text, checked from scratch

from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update

import app.modules.srs.service
from app.modules.curriculum.models import Card, Level
from app.modules.srs.models import CardSource, CardState
from tests.test_auth import auth, signup
from tests.test_curriculum import add_published, run_db

TODAY = "/srs/en-US/today"
# 15:00 UTC = 12:00 in America/Sao_Paulo (UTC-3), the profile time zone used by signup().
NOON = datetime(2026, 12, 1, 15, 0, tzinfo=UTC)


class Clock:
    def __init__(self, monkeypatch: pytest.MonkeyPatch) -> None:
        self.now = NOON
        monkeypatch.setattr(app.modules.srs.service, "utcnow", lambda: self.now)

    def advance(self, **delta: float) -> None:
        self.now += timedelta(**delta)


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch) -> Clock:
    return Clock(monkeypatch)


def seed(db_url: str, level: Level, count: int) -> None:
    add_published(db_url, level, count)


def login(api: TestClient, email: str = "ana@example.com") -> dict[str, str]:
    return auth(signup(api, email=email).json()["session_token"])


def fronts(cards: list[dict[str, Any]]) -> list[str]:
    return [c["front"] for c in cards]


def answer(api: TestClient, headers: dict[str, str], card: dict[str, Any], grade: str = "good") -> Any:
    return api.post(f"/srs/cards/{card['card_id']}/review", json={"grade": grade}, headers=headers)


def test_requires_login(api: TestClient) -> None:
    assert api.get(TODAY).status_code == 401


def test_releases_five_new_cards_in_order_once_per_day(api: TestClient, db_url: str, clock: Clock) -> None:
    seed(db_url, Level.A1, 12)
    headers = login(api)
    body = api.get(TODAY, headers=headers).json()
    assert fronts(body["new"]) == ["A1-1", "A1-2", "A1-3", "A1-4", "A1-5"]
    assert (body["released_today"], body["new_limit"], body["level"]) == (5, 5, "A1")
    assert (body["new"][0]["example"], body["new"][0]["example_back"]) == ("e1", "eb1")
    for card in body["new"]:
        assert answer(api, headers, card).status_code == 200

    clock.advance(hours=8)  # 20:00 local, same day
    again = api.get(TODAY, headers=headers).json()
    assert again["new"] == []
    assert again["released_today"] == 5


def test_day_follows_profile_time_zone(api: TestClient, db_url: str, clock: Clock) -> None:
    seed(db_url, Level.A1, 12)
    headers = login(api)
    clock.now = datetime(2026, 12, 2, 2, 30, tzinfo=UTC)  # 23:30 on Dec 1 in Sao Paulo
    assert api.get(TODAY, headers=headers).json()["date"] == "2026-12-01"
    clock.advance(hours=1)  # 00:30 on Dec 2 in Sao Paulo
    body = api.get(TODAY, headers=headers).json()
    assert body["date"] == "2026-12-02"
    assert body["released_today"] == 5
    assert fronts(body["new"])[-5:] == ["A1-6", "A1-7", "A1-8", "A1-9", "A1-10"]


def test_reviews_do_not_count_toward_new_limit(api: TestClient, db_url: str, clock: Clock) -> None:
    seed(db_url, Level.A1, 12)
    headers = login(api)
    for card in api.get(TODAY, headers=headers).json()["new"]:
        answer(api, headers, card)

    clock.advance(days=1)
    body = api.get(TODAY, headers=headers).json()
    assert fronts(body["reviews"]) == ["A1-1", "A1-2", "A1-3", "A1-4", "A1-5"]
    assert body["reviews_total"] == 5
    assert fronts(body["new"]) == ["A1-6", "A1-7", "A1-8", "A1-9", "A1-10"]


def test_unanswered_new_cards_stay_without_releasing_more(api: TestClient, db_url: str, clock: Clock) -> None:
    seed(db_url, Level.A1, 12)
    headers = login(api)
    api.get(TODAY, headers=headers)
    clock.advance(days=1)
    body = api.get(TODAY, headers=headers).json()
    assert len(body["new"]) == 10
    assert body["released_today"] == 5


def test_end_of_level_releases_only_what_is_left(api: TestClient, db_url: str, clock: Clock) -> None:
    seed(db_url, Level.A1, 3)
    seed(db_url, Level.A2, 3)
    headers = login(api)
    body = api.get(TODAY, headers=headers).json()
    assert fronts(body["new"]) == ["A1-1", "A1-2", "A1-3"]
    clock.advance(days=1)
    assert api.get(TODAY, headers=headers).json()["released_today"] == 0


def test_good_schedules_from_local_midnight(api: TestClient, db_url: str, clock: Clock) -> None:
    seed(db_url, Level.A1, 1)
    headers = login(api)
    card = api.get(TODAY, headers=headers).json()["new"][0]
    first = answer(api, headers, card).json()
    assert first["due_at"] == "2026-12-02T03:00:00Z"  # 00:00 on Dec 2 in Sao Paulo
    clock.now = datetime(2026, 12, 2, 3, 0, tzinfo=UTC)
    second = answer(api, headers, card).json()
    assert second["due_at"] == "2026-12-05T03:00:00Z"  # 3 days later


def test_again_brings_the_card_back_in_ten_minutes(api: TestClient, db_url: str, clock: Clock) -> None:
    seed(db_url, Level.A1, 1)
    headers = login(api)
    card = api.get(TODAY, headers=headers).json()["new"][0]
    answer(api, headers, card)
    clock.advance(days=1)
    assert answer(api, headers, card, "again").status_code == 200
    assert api.get(TODAY, headers=headers).json()["reviews"] == []
    clock.advance(minutes=10)
    assert fronts(api.get(TODAY, headers=headers).json()["reviews"]) == ["A1-1"]


def test_today_says_when_the_next_review_is_due(api: TestClient, db_url: str, clock: Clock) -> None:
    """BR-003: an empty review queue still tells when the next studied card comes back."""
    seed(db_url, Level.A1, 1)
    headers = login(api)
    body = api.get(TODAY, headers=headers).json()
    assert body["next_review_at"] is None  # a new card is not a review
    answer(api, headers, body["new"][0])
    assert api.get(TODAY, headers=headers).json()["next_review_at"] == "2026-12-02T03:00:00Z"
    clock.advance(days=1)
    body = api.get(TODAY, headers=headers).json()
    assert (fronts(body["reviews"]), body["next_review_at"]) == (["A1-1"], None)
    answer(api, headers, body["reviews"][0], "again")
    assert api.get(TODAY, headers=headers).json()["next_review_at"] == "2026-12-02T15:10:00Z"


def test_card_not_due_is_refused(api: TestClient, db_url: str, clock: Clock) -> None:
    seed(db_url, Level.A1, 1)
    headers = login(api)
    card = api.get(TODAY, headers=headers).json()["new"][0]
    assert answer(api, headers, card).status_code == 200
    resp = answer(api, headers, card)
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "CARD_NOT_DUE"


def test_other_users_card_and_unreleased_card_are_not_found(
    api: TestClient, db_url: str, clock: Clock
) -> None:
    seed(db_url, Level.A1, 6)
    ana = login(api)
    bia = login(api, "bia@example.com")
    released = api.get(TODAY, headers=ana).json()["new"]
    assert answer(api, bia, released[0]).status_code == 404

    async def sixth_card(db: Any) -> Any:
        return await db.scalar(select(Card.id).where(Card.position == 6))

    unreleased = {"card_id": run_db(db_url, sixth_card)}
    assert answer(api, ana, unreleased).status_code == 404


def test_review_accepts_only_the_grade(api: TestClient, db_url: str, clock: Clock) -> None:
    seed(db_url, Level.A1, 1)
    headers = login(api)
    card = api.get(TODAY, headers=headers).json()["new"][0]
    url = f"/srs/cards/{card['card_id']}/review"
    assert api.post(url, json={"grade": "good", "due_at": "2030-01-01"}, headers=headers).status_code == 422
    assert api.post(url, json={"grade": "easy"}, headers=headers).status_code == 422


def test_a_study_card_without_content_fails_instead_of_vanishing(
    api: TestClient, db_url: str, clock: Clock
) -> None:
    """Content leaves in the same transaction as its study state, so a state without content is a broken
    invariant: the request fails closed instead of hiding the card and counting it in `reviews_total`."""
    seed(db_url, Level.A1, 6)
    headers = login(api)
    api.get(TODAY, headers=headers)

    async def orphan(db: Any) -> None:
        state = await db.scalar(select(CardState).limit(1))
        await db.execute(update(CardState).where(CardState.id == state.id).values(source=CardSource.personal))
        await db.commit()

    run_db(db_url, orphan)
    resp = api.get(TODAY, headers=headers)
    assert (resp.status_code, resp.json()["error"]["code"]) == (500, "INTERNAL_ERROR")

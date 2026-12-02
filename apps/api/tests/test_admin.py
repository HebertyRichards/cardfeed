from collections.abc import Callable
from datetime import timedelta
from typing import Any

import fakeredis
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update

import app.modules.billing.service
import app.modules.srs.service
from app.modules.auth.models import Role, User
from app.modules.billing.models import PlanTier
from app.modules.curriculum.models import Level
from tests.test_auth import auth, signup, sync_db
from tests.test_billing import START, TERMS, Clock, member, plan_of
from tests.test_curriculum import add_published, use_chat
from tests.test_feed import word_reply

LEARNER = "ana@example.com"
REASON = {"reason": "support ticket 42"}

Join = Callable[..., dict[str, str]]


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch) -> Clock:
    c = Clock()
    monkeypatch.setattr(app.modules.billing.service, "utcnow", c)
    monkeypatch.setattr(app.modules.srs.service, "utcnow", c)
    return c


@pytest.fixture
def join(api: TestClient, db_url: str, redis_server: fakeredis.FakeServer) -> Join:
    """A verified learner (VIP with no end by default). The subscription row is written behind billing's
    back after sign-up cached the Free plan, so the cache is dropped."""

    def make(email: str = LEARNER, plan: PlanTier = PlanTier.vip) -> dict[str, str]:
        headers = member(api, db_url, email=email, plan=plan)
        cache = fakeredis.FakeRedis(server=redis_server)
        for key in cache.scan_iter("user:*:entitlement"):
            cache.delete(key)
        return headers

    return make


@pytest.fixture
def boss(api: TestClient, db_url: str) -> dict[str, str]:
    token = signup(api, email="boss@example.com", ip="boss").json()["session_token"]
    engine = sync_db(db_url)
    with engine.begin() as conn:
        conn.execute(update(User).where(User.email == "boss@example.com").values(role=Role.admin))
    engine.dispose()
    return auth(token)


def find(api: TestClient, boss: dict[str, str], q: str = "") -> list[dict[str, Any]]:
    resp = api.get("/admin/users", params={"q": q} if q else {}, headers=boss)
    assert resp.status_code == 200, resp.text
    users: list[dict[str, Any]] = resp.json()["users"]
    return users


def learner_id(api: TestClient, boss: dict[str, str], email: str = LEARNER) -> str:
    (found,) = find(api, boss, email)
    return str(found["id"])


def courtesy(api: TestClient, boss: dict[str, str], user_id: str, days: int = 30) -> Any:
    return api.post(f"/admin/users/{user_id}/courtesy", json={"days": days} | REASON, headers=boss)


def actions(api: TestClient, boss: dict[str, str]) -> list[dict[str, Any]]:
    found: list[dict[str, Any]] = api.get("/admin/actions", headers=boss).json()["actions"]
    return found


# ---------- access ----------


def test_admin_routes_need_the_admin_role(join: Join, api: TestClient, db_url: str) -> None:
    headers = join(plan=PlanTier.free)
    assert api.get("/admin/users").status_code == 401
    for path in ("/admin/users", "/admin/ai-usage", "/admin/actions", "/admin/changelog"):
        assert api.get(path, headers=headers).status_code == 403, path
    resp = api.post("/admin/changelog", json={"title": "t", "body": "b"}, headers=headers)
    assert resp.status_code == 403


# ---------- user search ----------


def test_search_shows_plan_status_and_levels(
    join: Join, api: TestClient, db_url: str, boss: dict[str, str]
) -> None:
    add_published(db_url, Level.A1, 6)
    headers = join()
    join(email="bruno@example.com", plan=PlanTier.free)
    api.get("/srs/en-US/today", headers=headers)

    (ana,) = find(api, boss, "ANA@")
    assert ana["email"] == LEARNER
    assert (ana["plan"], ana["status"], ana["current_period_end"]) == ("vip", "active", None)
    assert ana["levels"] == [{"language": "en-US", "level": "A1"}]
    assert ana["email_verified"] is True
    assert [u["email"] for u in find(api, boss)][:2] == ["bruno@example.com", LEARNER]  # newest first
    assert find(api, boss, "%") == []  # wildcards are literal
    assert api.get(f"/admin/users/{ana['id']}", headers=boss).json() == ana
    unknown = "00000000-0000-0000-0000-000000000000"
    assert api.get(f"/admin/users/{unknown}", headers=boss).json()["error"]["code"] == "NOT_FOUND"


# ---------- courtesy ----------


def test_courtesy_makes_vip_and_extends_from_the_period_end(
    join: Join, api: TestClient, db_url: str, boss: dict[str, str], clock: Clock
) -> None:
    headers = join(plan=PlanTier.free)
    user_id = learner_id(api, boss)

    first = courtesy(api, boss, user_id, 30)
    assert first.status_code == 200, first.text
    assert (first.json()["plan"], first.json()["status"]) == ("vip", "active")
    assert plan_of(api, headers) == "vip"
    clock.now = START + timedelta(days=5)
    second = courtesy(api, boss, user_id, 10).json()
    assert second["current_period_end"].startswith((START + timedelta(days=40)).date().isoformat())

    log = actions(api, boss)
    assert [a["action"] for a in log] == ["courtesy_granted", "courtesy_granted"]
    assert log[0]["admin_email"] == "boss@example.com"
    assert log[0]["target_email"] == LEARNER
    assert log[0]["reason"] == REASON["reason"]
    assert log[0]["until"].startswith((START + timedelta(days=40)).date().isoformat())


def test_courtesy_is_refused_and_not_logged(
    join: Join, api: TestClient, db_url: str, boss: dict[str, str], clock: Clock
) -> None:
    headers = join()  # VIP with no end date
    user_id = learner_id(api, boss)
    assert courtesy(api, boss, user_id).json()["error"]["code"] == "PLAN_CHANGE_NOT_ALLOWED"
    bruno = join(email="bruno@example.com")
    assert api.post("/billing/pause", json=TERMS, headers=bruno).status_code == 200
    paused = learner_id(api, boss, "bruno@example.com")
    assert courtesy(api, boss, paused).json()["error"]["code"] == "PLAN_CHANGE_NOT_ALLOWED"
    assert actions(api, boss) == []
    assert plan_of(api, headers) == "vip"


@pytest.mark.parametrize(
    "body",
    [
        {"days": 0} | REASON,
        {"days": 366} | REASON,
        {"days": 5, "reason": "no"},
        {"days": 5} | REASON | {"x": 1},
    ],
)
def test_courtesy_input_is_checked(
    join: Join, api: TestClient, db_url: str, boss: dict[str, str], body: Any
) -> None:
    join(plan=PlanTier.free)
    resp = api.post(f"/admin/users/{learner_id(api, boss)}/courtesy", json=body, headers=boss)
    assert resp.status_code == 422


def test_ending_vip_logs_it_and_free_users_are_refused(
    join: Join, api: TestClient, db_url: str, boss: dict[str, str], clock: Clock
) -> None:
    headers = join(plan=PlanTier.free)
    user_id = learner_id(api, boss)
    end = f"/admin/users/{user_id}/courtesy/end"
    assert api.post(end, json=REASON, headers=boss).json()["error"]["code"] == "PLAN_CHANGE_NOT_ALLOWED"
    courtesy(api, boss, user_id)
    ended = api.post(end, json=REASON, headers=boss).json()
    assert (ended["plan"], ended["status"]) == ("free", "expired")
    assert plan_of(api, headers) == "free"
    assert [a["action"] for a in actions(api, boss)] == ["courtesy_ended", "courtesy_granted"]


# ---------- AI usage ----------


def test_ai_usage_counts_tokens_and_cost_without_the_text(
    join: Join, api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, boss: dict[str, str]
) -> None:
    add_published(db_url, Level.A1, 6)
    headers = join()
    card = api.get("/srs/en-US/today", headers=headers).json()["new"][0]
    use_chat(api, "secret tutor answer", None, "another answer", word_reply())
    path = f"/feed/cards/{card['card_id']}/messages"
    assert api.post(path, json={"text": "private question"}, headers=headers).status_code == 201
    assert api.post(path, json={"text": "the AI is down"}, headers=headers).status_code == 503
    assert api.post(path, json={"text": "again"}, headers=headers).status_code == 201
    assert api.post("/srs/en-US/words", json={"word": "serendipity"}, headers=headers).status_code == 201

    user_id = learner_id(api, boss)
    mine = api.get(f"/admin/users/{user_id}/ai-usage", headers=boss)
    assert mine.status_code == 200
    body = mine.json()
    assert body["by_feature"] == [
        {"feature": "tutor", "calls": 2, "input_tokens": 200, "output_tokens": 100, "cost_usd": 0.0003},
        {"feature": "word", "calls": 1, "input_tokens": 100, "output_tokens": 50, "cost_usd": 0.00015},
    ]
    assert [(d["calls"], d["cost_usd"]) for d in body["by_day"]] == [(3, 0.00045)]
    assert "secret" not in mine.text and "private" not in mine.text

    overview = api.get("/admin/ai-usage", params={"days": 7}, headers=boss).json()
    assert overview["by_plan"] == [
        {"plan": "vip", "calls": 3, "input_tokens": 300, "output_tokens": 150, "cost_usd": 0.00045}
    ]
    (top,) = overview["top_users"]
    assert (top["email"], top["plan"], top["calls"]) == (LEARNER, "vip", 3)
    assert api.get("/admin/ai-usage", params={"days": 91}, headers=boss).status_code == 422


# ---------- changelog ----------


def test_changelog_reaches_learners_only_when_published(
    join: Join, api: TestClient, db_url: str, boss: dict[str, str]
) -> None:
    headers = join(plan=PlanTier.free)
    created = api.post("/admin/changelog", json={"title": "New", "body": "Line 1\nLine 2"}, headers=boss)
    assert created.status_code == 201
    entry = created.json()
    assert entry["published_at"] is None
    assert api.get("/changelog", headers=headers).json() == {"entries": []}

    path = f"/admin/changelog/{entry['id']}"
    edited = api.patch(path, json={"title": "Audio is here"}, headers=boss).json()
    assert (edited["title"], edited["body"]) == ("Audio is here", "Line 1\nLine 2")
    first = api.post(f"{path}/publish", headers=boss).json()["published_at"]
    assert api.post(f"{path}/publish", headers=boss).json()["published_at"] == first
    (seen,) = api.get("/changelog", headers=headers).json()["entries"]
    assert (seen["title"], seen["body"], seen["published_at"]) == ("Audio is here", "Line 1\nLine 2", first)
    assert set(seen) == {"id", "title", "body", "published_at"}

    assert api.delete(path, headers=boss).status_code == 204
    assert api.delete(path, headers=boss).json()["error"]["code"] == "NOT_FOUND"
    assert api.get("/changelog", headers=headers).json() == {"entries": []}
    assert [a["action"] for a in actions(api, boss)] == [
        "changelog_deleted",
        "changelog_published",
        "changelog_edited",
        "changelog_created",
    ]


@pytest.mark.parametrize(
    "body",
    [{"title": "", "body": "b"}, {"title": "x" * 121, "body": "b"}, {"title": "t", "body": "b", "id": "x"}],
)
def test_changelog_input_is_checked(api: TestClient, boss: dict[str, str], body: Any) -> None:
    assert api.post("/admin/changelog", json=body, headers=boss).status_code == 422


def test_changelog_needs_a_session(api: TestClient) -> None:
    assert api.get("/changelog").status_code == 401


def test_promo_credits_are_granted_and_logged(api: TestClient, join: Join, boss: dict[str, str]) -> None:
    headers = join(plan=PlanTier.free)
    user_id = learner_id(api, boss)
    path = f"/admin/users/{user_id}/promo-credits"
    assert api.post(path, json={"credits": 5, "days": 10} | REASON, headers=boss).status_code == 204
    assert api.post(path, json={"credits": 101, "days": 10} | REASON, headers=boss).status_code == 422
    assert api.get("/quota/audio", headers=headers).json()["promo_credits"] == 5
    (logged,) = actions(api, boss)
    assert (logged["action"], logged["target_email"], logged["reason"]) == (
        "promo_granted",
        LEARNER,
        REASON["reason"],
    )

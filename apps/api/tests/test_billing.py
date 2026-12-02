import asyncio
import uuid
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from typing import Any

import fakeredis
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, select, update
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

import app.modules.billing.service
import app.modules.srs.service
from app.core.email import Delivery
from app.core.errors import AppError
from app.modules.auth.models import User
from app.modules.billing import service as billing
from app.modules.billing.models import Pause, PlanTier, Subscription, SubscriptionStatus
from app.modules.curriculum.models import Level
from app.modules.exams.models import Attempt
from app.modules.srs.models import CardState
from tests.test_auth import auth, signup, sync_db
from tests.test_curriculum import add_published, use_chat
from tests.test_feed import add_word, usage, word_reply

START = datetime(2026, 12, 1, 15, 0, tzinfo=UTC)  # 12:00 in America/Sao_Paulo
TERMS = {"accept_terms": True}


class Clock:
    def __init__(self) -> None:
        self.now = START

    def __call__(self) -> datetime:
        return self.now


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch) -> Clock:
    c = Clock()
    monkeypatch.setattr(app.modules.billing.service, "utcnow", c)
    monkeypatch.setattr(app.modules.srs.service, "utcnow", c)
    return c


def member(
    api: TestClient, db_url: str, email: str = "ana@example.com", plan: PlanTier = PlanTier.vip
) -> dict[str, str]:
    """A verified learner; on VIP, with a subscription that has no end."""
    token = signup(api, email=email, ip=email).json()["session_token"]
    engine = sync_db(db_url)
    with engine.begin() as conn:
        conn.execute(update(User).where(User.email == email).values(email_verified_at=START))
        if plan == PlanTier.vip:
            user_id = conn.execute(select(User.id).where(User.email == email)).scalar_one()
            conn.execute(
                insert(Subscription).values(
                    user_id=user_id,
                    plan_tier=PlanTier.vip,
                    status=SubscriptionStatus.active,
                    created_at=START,
                    updated_at=START,
                )
            )
    engine.dispose()
    return auth(token)


def due_dates(db_url: str) -> dict[uuid.UUID, datetime]:
    engine = sync_db(db_url)
    with engine.connect() as conn:
        rows = {
            card_id: as_utc(due) for card_id, due in conn.execute(select(CardState.card_id, CardState.due_at))
        }
    engine.dispose()
    return rows


def pauses(db_url: str) -> list[Any]:
    engine = sync_db(db_url)
    with engine.connect() as conn:
        rows = list(conn.execute(select(Pause).order_by(Pause.paused_at)))
    engine.dispose()
    return rows


def as_utc(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


def test_free_account_cannot_pause(api: TestClient, db_url: str, clock: Clock) -> None:
    headers = member(api, db_url, plan=PlanTier.free)
    assert api.get("/billing/status", headers=headers).json()["can_pause"] is False
    r = api.post("/billing/pause", json=TERMS, headers=headers)
    assert (r.status_code, r.json()["error"]["code"]) == (403, "PAUSE_NOT_ALLOWED")
    assert pauses(db_url) == []


def test_pause_needs_the_terms_accepted(api: TestClient, db_url: str, clock: Clock) -> None:
    headers = member(api, db_url)
    assert api.post("/billing/pause", json={"accept_terms": False}, headers=headers).status_code == 422
    assert api.post("/billing/pause", json={}, headers=headers).status_code == 422
    assert pauses(db_url) == []


def test_paused_account_is_frozen(api: TestClient, db_url: str, clock: Clock) -> None:
    add_published(db_url, Level.A1, 6)
    headers = member(api, db_url)
    card_id = api.get("/srs/en-US/today", headers=headers).json()["new"][0]["card_id"]
    body = api.post("/billing/pause", json=TERMS, headers=headers).json()
    assert body["status"] == "paused"
    assert body["min_resume_at"] == "2026-12-16T15:00:00Z"
    assert body["max_resume_at"] == "2027-06-01T15:00:00Z"
    frozen = [
        api.get("/srs/en-US/today", headers=headers),
        api.post(f"/srs/cards/{card_id}/review", json={"grade": "good"}, headers=headers),
        api.get("/srs/en-US/words", headers=headers),
        api.post("/srs/en-US/words", json={"word": "serendipity"}, headers=headers),
        api.get(f"/feed/cards/{card_id}/messages", headers=headers),
        api.post(f"/feed/cards/{card_id}/messages", json={"text": "Why?"}, headers=headers),
        api.get("/feed/usage", headers=headers),
        api.get("/exams/en-US/status", headers=headers),
        api.get(f"/audio/{uuid.uuid4()}", headers=headers),
    ]
    assert [(r.status_code, r.json()["error"]["code"]) for r in frozen] == [(403, "ACCOUNT_PAUSED")] * len(
        frozen
    )
    assert api.get("/auth/me", headers=headers).status_code == 200
    assert api.get("/billing/status", headers=headers).json()["status"] == "paused"


def test_second_pause_is_refused(api: TestClient, db_url: str, clock: Clock) -> None:
    headers = member(api, db_url)
    assert api.post("/billing/pause", json=TERMS, headers=headers).status_code == 200
    r = api.post("/billing/pause", json=TERMS, headers=headers)
    assert (r.status_code, r.json()["error"]["code"]) == (409, "ALREADY_PAUSED")
    assert len(pauses(db_url)) == 1


def test_resume_only_after_15_days_and_shifts_due_dates(api: TestClient, db_url: str, clock: Clock) -> None:
    add_published(db_url, Level.A1, 6)
    headers = member(api, db_url)
    api.get("/srs/en-US/today", headers=headers)
    before = due_dates(db_url)
    api.post("/billing/pause", json=TERMS, headers=headers)

    clock.now = START + timedelta(days=15) - timedelta(seconds=1)
    r = api.post("/billing/resume", headers=headers)
    assert (r.status_code, r.json()["error"]["code"]) == (409, "PAUSE_MIN_DURATION_NOT_REACHED")
    assert due_dates(db_url) == before

    clock.now = START + timedelta(days=20, hours=3)
    r = api.post("/billing/resume", headers=headers)
    assert r.status_code == 200 and r.json()["status"] == "active"
    assert due_dates(db_url) == {c: d + timedelta(days=20, hours=3) for c, d in before.items()}
    assert api.get("/srs/en-US/today", headers=headers).status_code == 200
    r = api.post("/billing/resume", headers=headers)
    assert (r.status_code, r.json()["error"]["code"]) == (409, "NOT_PAUSED")


def test_new_pause_waits_30_days_after_a_resume(api: TestClient, db_url: str, clock: Clock) -> None:
    headers = member(api, db_url)
    api.post("/billing/pause", json=TERMS, headers=headers)
    clock.now = START + timedelta(days=15)
    api.post("/billing/resume", headers=headers)

    clock.now = START + timedelta(days=45) - timedelta(seconds=1)
    r = api.post("/billing/pause", json=TERMS, headers=headers)
    assert (r.status_code, r.json()["error"]["code"]) == (403, "PAUSE_NOT_ALLOWED")
    clock.now = START + timedelta(days=45)
    assert api.post("/billing/pause", json=TERMS, headers=headers).status_code == 200


def test_open_exam_attempt_blocks_the_pause(api: TestClient, db_url: str, clock: Clock) -> None:
    headers = member(api, db_url)
    engine = sync_db(db_url)
    with engine.begin() as conn:
        user_id = conn.execute(select(User.id)).scalar_one()
        conn.execute(
            insert(Attempt).values(
                id=uuid.uuid4(),
                user_id=user_id,
                language="en-US",
                level="A1",
                questions=[],
                created_at=START,
                expires_at=START + timedelta(minutes=30),
            )
        )
    engine.dispose()
    assert api.get("/billing/status", headers=headers).json()["can_pause"] is False
    r = api.post("/billing/pause", json=TERMS, headers=headers)
    assert (r.status_code, r.json()["error"]["code"]) == (409, "EXAM_ATTEMPT_OPEN")

    clock.now = START + timedelta(minutes=31)  # the attempt expired, so it no longer blocks
    assert api.post("/billing/pause", json=TERMS, headers=headers).status_code == 200


def test_pause_past_6_months_resumes_at_the_next_request(api: TestClient, db_url: str, clock: Clock) -> None:
    add_published(db_url, Level.A1, 6)
    headers = member(api, db_url)
    api.get("/srs/en-US/today", headers=headers)
    before = due_dates(db_url)
    api.post("/billing/pause", json=TERMS, headers=headers)

    clock.now = datetime(2027, 7, 1, tzinfo=UTC)  # a month after max_resume_at
    assert api.get("/srs/en-US/today", headers=headers).status_code == 200
    frozen = datetime(2027, 6, 1, 15, 0, tzinfo=UTC) - START  # counts until max_resume_at, not until now
    after = due_dates(db_url)
    assert {c: after[c] for c in before} == {c: d + frozen for c, d in before.items()}
    (pause,) = pauses(db_url)
    assert as_utc(pause.resumed_at) == datetime(2027, 6, 1, 15, 0, tzinfo=UTC)


def test_six_months_clamp_to_the_end_of_the_month() -> None:
    aug_31 = datetime(2026, 8, 31, 15, 0, tzinfo=UTC)  # 12:00 in Sao Paulo
    assert billing._add_months(aug_31, 6, "America/Sao_Paulo") == datetime(2027, 2, 28, 15, 0, tzinfo=UTC)


class FakeMailer:
    def __init__(self, ok: bool = True, refuse: set[str] | None = None) -> None:
        self.ok = ok
        self.refuse = refuse or set()
        self.sent: list[tuple[str, str, str]] = []

    async def deliver(self, to: str, subject: str, text: str) -> Delivery:
        self.sent.append((to, subject, text))
        if to in self.refuse:
            return "refused"
        return "sent" if self.ok else "failed"

    async def send(self, to: str, subject: str, text: str) -> bool:
        return await self.deliver(to, subject, text) == "sent"


def call(
    db_url: str, redis_server: fakeredis.FakeServer, fn: Callable[..., Awaitable[Any]], *args: Any
) -> Any:
    """Runs a billing service function with its own session, on the same Redis as the API."""

    async def go() -> Any:
        engine = create_async_engine(db_url)
        redis = fakeredis.FakeAsyncRedis(server=redis_server)
        try:
            async with async_sessionmaker(engine, expire_on_commit=False)() as db:
                return await fn(db, redis, *args)
        finally:
            await redis.aclose()
            await engine.dispose()

    return asyncio.run(go())


def run_daily(db_url: str, redis_server: fakeredis.FakeServer, mailer: FakeMailer, now: datetime) -> None:
    call(db_url, redis_server, billing.run_daily, mailer, now)


def test_daily_job_sends_each_notice_once_then_resumes(
    api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, clock: Clock
) -> None:
    add_published(db_url, Level.A1, 6)
    headers = member(api, db_url)
    api.get("/srs/en-US/today", headers=headers)
    before = due_dates(db_url)
    api.post("/billing/pause", json=TERMS, headers=headers)
    end = datetime(2027, 6, 1, 15, 0, tzinfo=UTC)
    mailer = FakeMailer()

    run_daily(db_url, redis_server, mailer, end - timedelta(days=8))
    assert mailer.sent == []
    run_daily(db_url, redis_server, mailer, end - timedelta(days=6))
    run_daily(db_url, redis_server, mailer, end - timedelta(days=5))
    assert [(to, subject) for to, subject, _ in mailer.sent] == [
        ("ana@example.com", "Your pause ends in 7 days")
    ]
    assert "2027-06-01 12:00 (America/Sao_Paulo)" in mailer.sent[0][2]

    run_daily(db_url, redis_server, mailer, end - timedelta(hours=12))
    run_daily(db_url, redis_server, mailer, end - timedelta(hours=6))
    assert [subject for _, subject, _ in mailer.sent][1:] == ["Your pause ends in 24 hours"]

    run_daily(db_url, redis_server, mailer, end + timedelta(days=2))
    (pause,) = pauses(db_url)
    assert as_utc(pause.resumed_at) == end
    assert due_dates(db_url) == {c: d + (end - START) for c, d in before.items()}
    clock.now = end + timedelta(days=2)
    assert api.get("/srs/en-US/today", headers=headers).status_code == 200
    assert len(mailer.sent) == 2


def test_failed_notice_is_sent_again_by_the_next_run(
    api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, clock: Clock
) -> None:
    headers = member(api, db_url)
    api.post("/billing/pause", json=TERMS, headers=headers)
    end = datetime(2027, 6, 1, 15, 0, tzinfo=UTC)
    down = FakeMailer(ok=False)
    run_daily(db_url, redis_server, down, end - timedelta(days=6))
    (pause,) = pauses(db_url)
    assert pause.notice_7d_sent_at is None
    up = FakeMailer()
    run_daily(db_url, redis_server, up, end - timedelta(days=5))
    assert len(up.sent) == 1
    (pause,) = pauses(db_url)
    assert pause.notice_7d_sent_at is not None


# ---------- plans and transitions (3.1) ----------


def user_id(db_url: str, email: str = "ana@example.com") -> uuid.UUID:
    engine = sync_db(db_url)
    with engine.connect() as conn:
        found: uuid.UUID = conn.execute(select(User.id).where(User.email == email)).scalar_one()
    engine.dispose()
    return found


def subscription(db_url: str) -> Any:
    engine = sync_db(db_url)
    with engine.connect() as conn:
        row = conn.execute(select(Subscription)).one_or_none()
    engine.dispose()
    return row


def plan_of(api: TestClient, headers: dict[str, str]) -> str:
    plan: str = api.get("/auth/me", headers=headers).json()["plan"]
    return plan


def test_a_new_account_is_free_without_a_subscription(api: TestClient, db_url: str, clock: Clock) -> None:
    headers = member(api, db_url, plan=PlanTier.free)
    assert plan_of(api, headers) == "free"
    assert api.get("/billing/status", headers=headers).json()["plan"] == "free"
    assert subscription(db_url) is None


def test_free_to_vip_applies_at_once_and_keeps_todays_usage(
    api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, clock: Clock
) -> None:
    add_published(db_url, Level.A1, 6)
    headers = member(api, db_url, plan=PlanTier.free)
    words = ["apple", "river", "window", "garden"]
    use_chat(api, *[word_reply(w) for w in words])
    assert [add_word(api, headers, w).status_code for w in words] == [201, 201, 201, 429]

    granted = call(db_url, redis_server, billing.grant_vip, user_id(db_url), START + timedelta(days=30))
    assert granted == (PlanTier.vip, SubscriptionStatus.active)
    assert plan_of(api, headers) == "vip"
    words_today = usage(api, headers)["words"]
    assert (words_today["used"], words_today["limit"]) == (3, 20)
    use_chat(api, word_reply("garden"))
    assert add_word(api, headers, "garden").status_code == 201


def test_vip_ends_with_its_period(
    api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, clock: Clock
) -> None:
    headers = member(api, db_url, plan=PlanTier.free)
    end = START + timedelta(days=30)
    call(db_url, redis_server, billing.grant_vip, user_id(db_url), end)
    assert plan_of(api, headers) == "vip"

    run_daily(db_url, redis_server, FakeMailer(), end - timedelta(seconds=1))
    assert plan_of(api, headers) == "vip"
    run_daily(db_url, redis_server, FakeMailer(), end)
    assert plan_of(api, headers) == "free"
    sub = subscription(db_url)
    assert (sub.plan_tier, sub.status) == (PlanTier.free, SubscriptionStatus.expired)


def test_an_ended_period_counts_as_free_before_the_job_runs() -> None:
    end = START + timedelta(days=30)
    sub = Subscription(plan_tier=PlanTier.vip, status=SubscriptionStatus.canceled, current_period_end=end)
    assert billing._effective(sub, end - timedelta(seconds=1)) == (PlanTier.vip, SubscriptionStatus.canceled)
    assert billing._effective(sub, end) == (PlanTier.free, SubscriptionStatus.expired)
    sub.status = SubscriptionStatus.paused  # a paused period never runs out
    assert billing._effective(sub, end + timedelta(days=90)) == (PlanTier.vip, SubscriptionStatus.paused)


def test_cancel_keeps_vip_until_the_period_ends(
    api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, clock: Clock
) -> None:
    headers = member(api, db_url, plan=PlanTier.free)
    end = START + timedelta(days=30)
    call(db_url, redis_server, billing.grant_vip, user_id(db_url), end)
    canceled = call(db_url, redis_server, billing.cancel, user_id(db_url))
    assert canceled == (PlanTier.vip, SubscriptionStatus.canceled)
    assert plan_of(api, headers) == "vip"
    r = api.post("/billing/pause", json=TERMS, headers=headers)
    assert (r.status_code, r.json()["error"]["code"]) == (403, "PAUSE_NOT_ALLOWED")

    run_daily(db_url, redis_server, FakeMailer(), end)
    assert plan_of(api, headers) == "free"


def test_cancel_without_a_period_end_ends_now(
    api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, clock: Clock
) -> None:
    headers = member(api, db_url)
    assert call(db_url, redis_server, billing.cancel, user_id(db_url)) == (
        PlanTier.free,
        SubscriptionStatus.expired,
    )
    assert plan_of(api, headers) == "free"


def test_refused_transitions(
    api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, clock: Clock
) -> None:
    headers = member(api, db_url, plan=PlanTier.free)
    uid = user_id(db_url)

    def refused(fn: Callable[..., Awaitable[Any]], *args: Any) -> None:
        with pytest.raises(AppError) as err:
            call(db_url, redis_server, fn, uid, *args)
        assert err.value.code == "PLAN_CHANGE_NOT_ALLOWED"

    refused(billing.cancel)
    refused(billing.revoke)
    refused(billing.grant_vip, START)  # a period that already ended

    call(db_url, redis_server, billing.grant_vip, uid, None)
    api.post("/billing/pause", json=TERMS, headers=headers)
    refused(billing.grant_vip, None)
    refused(billing.cancel)
    assert subscription(db_url).status == SubscriptionStatus.paused


def test_resume_moves_the_paid_period_by_the_paused_time(
    api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, clock: Clock
) -> None:
    headers = member(api, db_url, plan=PlanTier.free)
    call(db_url, redis_server, billing.grant_vip, user_id(db_url), START + timedelta(days=60))
    api.post("/billing/pause", json=TERMS, headers=headers)
    assert subscription(db_url).status == SubscriptionStatus.paused

    clock.now = START + timedelta(days=20)
    assert api.post("/billing/resume", headers=headers).status_code == 200
    sub = subscription(db_url)
    assert sub.status == SubscriptionStatus.active
    assert as_utc(sub.current_period_end) == START + timedelta(days=80)


def test_revoke_ends_vip_and_an_open_pause_at_once(
    api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, clock: Clock
) -> None:
    add_published(db_url, Level.A1, 6)
    headers = member(api, db_url)
    api.get("/srs/en-US/today", headers=headers)
    before = due_dates(db_url)
    api.post("/billing/pause", json=TERMS, headers=headers)

    clock.now = START + timedelta(days=3)  # before the 15 days a learner must wait
    revoked = call(db_url, redis_server, billing.revoke, user_id(db_url))
    assert revoked == (PlanTier.free, SubscriptionStatus.expired)
    (pause,) = pauses(db_url)
    assert as_utc(pause.resumed_at) == clock.now
    assert due_dates(db_url) == {c: d + timedelta(days=3) for c, d in before.items()}
    assert plan_of(api, headers) == "free"
    assert api.get("/srs/en-US/today", headers=headers).status_code == 200


def test_notice_run_stops_after_three_failed_sends(
    api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, clock: Clock
) -> None:
    for n in range(5):
        headers = member(api, db_url, email=f"vip{n}@example.com")
        assert api.post("/billing/pause", json=TERMS, headers=headers).status_code == 200
    end = datetime(2027, 6, 1, 15, 0, tzinfo=UTC)
    down = FakeMailer(ok=False)
    run_daily(db_url, redis_server, down, end - timedelta(days=6))
    assert len(down.sent) == 3
    assert all(p.notice_7d_sent_at is None for p in pauses(db_url))
    up = FakeMailer()
    run_daily(db_url, redis_server, up, end - timedelta(days=5))
    assert len(up.sent) == 5


def test_refused_addresses_do_not_stop_the_notice_run(
    api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, clock: Clock
) -> None:
    for n in range(5):
        headers = member(api, db_url, email=f"vip{n}@example.com")
        assert api.post("/billing/pause", json=TERMS, headers=headers).status_code == 200
    end = datetime(2027, 6, 1, 15, 0, tzinfo=UTC)
    mailer = FakeMailer(refuse={f"vip{n}@example.com" for n in range(3)})
    run_daily(db_url, redis_server, mailer, end - timedelta(days=6))
    assert len(mailer.sent) == 5
    assert sum(p.notice_7d_sent_at is not None for p in pauses(db_url)) == 2

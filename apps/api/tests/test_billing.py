import asyncio
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import fakeredis
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, select, update
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

import app.modules.billing.service
import app.modules.srs.service
from app.modules.auth.models import Plan, User
from app.modules.billing import service as billing
from app.modules.billing.models import Pause
from app.modules.curriculum.models import Level
from app.modules.exams.models import Attempt
from app.modules.srs.models import CardState
from tests.test_auth import auth, signup, sync_db
from tests.test_curriculum import add_published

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
    api: TestClient, db_url: str, email: str = "ana@example.com", plan: Plan = Plan.vip
) -> dict[str, str]:
    token = signup(api, email=email, ip=email).json()["session_token"]
    engine = sync_db(db_url)
    with engine.begin() as conn:
        conn.execute(update(User).where(User.email == email).values(email_verified_at=START, plan=plan))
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
    headers = member(api, db_url, plan=Plan.free)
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
    def __init__(self, ok: bool = True) -> None:
        self.ok = ok
        self.sent: list[tuple[str, str, str]] = []

    async def send(self, to: str, subject: str, text: str) -> bool:
        self.sent.append((to, subject, text))
        return self.ok


def run_daily(db_url: str, mailer: FakeMailer, now: datetime) -> None:
    async def go() -> None:
        engine = create_async_engine(db_url)
        redis = fakeredis.FakeAsyncRedis()
        try:
            async with async_sessionmaker(engine, expire_on_commit=False)() as db:
                await billing.run_daily(db, redis, mailer, now)  # type: ignore[arg-type]
        finally:
            await redis.aclose()
            await engine.dispose()

    asyncio.run(go())


def test_daily_job_sends_each_notice_once_then_resumes(api: TestClient, db_url: str, clock: Clock) -> None:
    add_published(db_url, Level.A1, 6)
    headers = member(api, db_url)
    api.get("/srs/en-US/today", headers=headers)
    before = due_dates(db_url)
    api.post("/billing/pause", json=TERMS, headers=headers)
    end = datetime(2027, 6, 1, 15, 0, tzinfo=UTC)
    mailer = FakeMailer()

    run_daily(db_url, mailer, end - timedelta(days=8))
    assert mailer.sent == []
    run_daily(db_url, mailer, end - timedelta(days=6))
    run_daily(db_url, mailer, end - timedelta(days=5))
    assert [(to, subject) for to, subject, _ in mailer.sent] == [
        ("ana@example.com", "Your pause ends in 7 days")
    ]
    assert "2027-06-01 12:00 (America/Sao_Paulo)" in mailer.sent[0][2]

    run_daily(db_url, mailer, end - timedelta(hours=12))
    run_daily(db_url, mailer, end - timedelta(hours=6))
    assert [subject for _, subject, _ in mailer.sent][1:] == ["Your pause ends in 24 hours"]

    run_daily(db_url, mailer, end + timedelta(days=2))
    (pause,) = pauses(db_url)
    assert as_utc(pause.resumed_at) == end
    assert due_dates(db_url) == {c: d + (end - START) for c, d in before.items()}
    clock.now = end + timedelta(days=2)
    assert api.get("/srs/en-US/today", headers=headers).status_code == 200
    assert len(mailer.sent) == 2


def test_failed_notice_is_sent_again_by_the_next_run(api: TestClient, db_url: str, clock: Clock) -> None:
    headers = member(api, db_url)
    api.post("/billing/pause", json=TERMS, headers=headers)
    end = datetime(2027, 6, 1, 15, 0, tzinfo=UTC)
    down = FakeMailer(ok=False)
    run_daily(db_url, down, end - timedelta(days=6))
    (pause,) = pauses(db_url)
    assert pause.notice_7d_sent_at is None
    up = FakeMailer()
    run_daily(db_url, up, end - timedelta(days=5))
    assert len(up.sent) == 1
    (pause,) = pauses(db_url)
    assert pause.notice_7d_sent_at is not None

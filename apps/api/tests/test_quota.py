import asyncio
import uuid
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from typing import Any

import fakeredis
import pytest
from fastapi.testclient import TestClient
from redis.exceptions import ConnectionError as RedisConnectionError
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

import app.modules.billing.service
import app.modules.quota.service
from app.core.errors import AppError
from app.modules.auth.models import User
from app.modules.billing import service as billing
from app.modules.billing.models import PlanTier
from app.modules.quota import service as quota
from app.modules.quota.models import AudioUsage
from tests.test_auth import sync_db
from tests.test_billing import TERMS, member

# Tuesday 2099-12-01 12:00 in America/Sao_Paulo; the learner's Free week starts on Thursday (3). The date must
# stay in the future: the Lua script sets EXPIREAT from this clock; fakeredis expires keys on the real one.
NOON = datetime(2099, 12, 1, 15, 0, tzinfo=UTC)
THURSDAY = 3


class Clock:
    def __init__(self) -> None:
        self.now = NOON

    def __call__(self) -> datetime:
        return self.now


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch) -> Clock:
    c = Clock()
    monkeypatch.setattr(app.modules.quota.service, "utcnow", c)
    monkeypatch.setattr(app.modules.billing.service, "utcnow", c)
    return c


class Learner:
    def __init__(
        self, api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, plan: PlanTier
    ) -> None:
        self.db_url, self.redis_server = db_url, redis_server
        self.headers = member(api, db_url, plan=plan)
        engine = sync_db(db_url)
        with engine.begin() as conn:
            conn.execute(update(User).values(free_reset_weekday=THURSDAY))
            self.id: uuid.UUID = conn.execute(select(User.id)).scalar_one()
        engine.dispose()
        self.forget_plan()

    def forget_plan(self) -> None:
        cache = fakeredis.FakeRedis(server=self.redis_server)
        for key in cache.scan_iter("user:*:entitlement"):
            cache.delete(key)

    def run(self, fn: Callable[..., Awaitable[Any]], *args: Any, redis: Any = None) -> Any:
        async def go() -> Any:
            engine = create_async_engine(self.db_url)
            client = redis or fakeredis.FakeAsyncRedis(server=self.redis_server)
            try:
                async with async_sessionmaker(engine, expire_on_commit=False)() as db:
                    user = await db.get(User, self.id)
                    return await fn(db, client, user, *args)
            finally:
                await engine.dispose()

        return asyncio.run(go())

    def take(self, redis: Any = None) -> quota.Ticket:
        ticket: quota.Ticket = self.run(quota.take, 300, redis=redis)
        return ticket

    def take_many(self, count: int) -> None:
        for _ in range(count):
            self.take()

    def refused(self) -> str:
        with pytest.raises(AppError) as caught:
            self.take()
        return caught.value.code.value

    def status(self) -> dict[str, Any]:
        out: dict[str, Any] = self.run(quota.status).model_dump()
        return out

    def give_back(self, ticket: quota.Ticket) -> None:
        self.run(lambda db, _redis, _user: quota.give_back(db, ticket))

    def grant(self, credits: int, expires_at: datetime) -> None:
        async def grant(db: Any, _redis: Any, user: User) -> None:
            await quota.grant_promo(db, user.id, credits, expires_at)
            await db.commit()

        self.run(grant)

    def change_plan(self, fn: Callable[..., Awaitable[Any]], *args: Any) -> None:
        self.run(lambda db, redis, user: fn(db, redis, user.id, *args))


@pytest.fixture
def vip(api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, clock: Clock) -> Learner:
    return Learner(api, db_url, redis_server, PlanTier.vip)


@pytest.fixture
def free(api: TestClient, db_url: str, redis_server: fakeredis.FakeServer, clock: Clock) -> Learner:
    return Learner(api, db_url, redis_server, PlanTier.free)


def logs(db_url: str) -> list[Any]:
    engine = sync_db(db_url)
    with engine.begin() as conn:
        rows = list(conn.execute(select(AudioUsage.source, AudioUsage.plan, AudioUsage.characters)))
    engine.dispose()
    return rows


def test_vip_gets_10_per_local_day(vip: Learner, clock: Clock, db_url: str) -> None:
    vip.take_many(10)
    assert vip.refused() == "AUDIO_QUOTA_REACHED"
    status = vip.status()
    assert (status["period"], status["used"], status["limit"]) == ("day", 10, 10)
    assert status["resets_at"] == datetime(2099, 12, 2, 3, 0, tzinfo=UTC)  # 00:00 in Sao Paulo
    assert len(logs(db_url)) == 10
    clock.now = datetime(2099, 12, 2, 2, 59, tzinfo=UTC)
    assert vip.refused() == "AUDIO_QUOTA_REACHED"
    clock.now = datetime(2099, 12, 2, 3, 0, tzinfo=UTC)
    vip.take()


def test_free_gets_10_per_week_from_the_signup_weekday(free: Learner, clock: Clock) -> None:
    free.take_many(10)
    assert free.refused() == "AUDIO_QUOTA_REACHED"
    status = free.status()
    assert status["period"] == "week"
    assert status["resets_at"] == datetime(2099, 12, 3, 3, 0, tzinfo=UTC)  # Thursday 00:00 local
    clock.now = datetime(2099, 12, 2, 15, 0, tzinfo=UTC)  # a new day, same week
    assert free.refused() == "AUDIO_QUOTA_REACHED"
    clock.now = datetime(2099, 12, 3, 3, 0, tzinfo=UTC)
    free.take()
    assert free.status()["used"] == 1


def test_free_to_vip_keeps_todays_usage(free: Learner) -> None:
    free.take_many(3)
    free.change_plan(billing.grant_vip, None)
    status = free.status()
    assert (status["period"], status["used"]) == ("day", 3)
    free.take_many(7)
    assert free.refused() == "AUDIO_QUOTA_REACHED"


def test_vip_to_free_waits_for_the_weekly_reset(vip: Learner, clock: Clock) -> None:
    vip.take_many(10)
    vip.change_plan(billing.revoke)
    clock.now = NOON + timedelta(hours=14)  # the next local day
    status = vip.status()
    assert (status["period"], status["used"], status["limit"]) == ("week", 10, 10)
    assert vip.refused() == "AUDIO_QUOTA_REACHED"


def test_promo_credits_come_after_the_quota_and_expire(vip: Learner, clock: Clock, db_url: str) -> None:
    vip.grant(2, NOON + timedelta(days=3))
    vip.take()
    assert vip.status()["promo_credits"] == 2  # the quota goes first
    vip.take_many(9)
    promo = vip.take()
    assert promo.source.value == "promo"
    assert vip.status()["promo_credits"] == 1
    vip.give_back(promo)
    assert vip.status()["promo_credits"] == 2
    clock.now = NOON + timedelta(days=3)
    assert vip.status()["promo_credits"] == 0
    clock.now = NOON + timedelta(days=3, hours=-1)
    vip.take_many(10)  # a new day
    vip.take_many(2)
    assert vip.refused() == "AUDIO_QUOTA_REACHED"
    assert [row.source.value for row in logs(db_url)].count("promo") == 2


def test_give_back_returns_the_unit_and_drops_the_log(vip: Learner, db_url: str) -> None:
    ticket = vip.take()
    assert vip.status()["used"] == 1
    vip.give_back(ticket)
    assert vip.status()["used"] == 0
    assert logs(db_url) == []


def test_giving_back_twice_refunds_once(vip: Learner, clock: Clock) -> None:
    vip.grant(1, NOON + timedelta(days=3))
    vip.take_many(10)
    promo = vip.take()
    vip.give_back(promo)
    vip.give_back(promo)
    assert vip.status()["promo_credits"] == 1


def test_paused_account_gets_nothing(vip: Learner, api: TestClient) -> None:
    vip.grant(5, NOON + timedelta(days=30))
    assert api.post("/billing/pause", json=TERMS, headers=vip.headers).status_code == 200
    assert vip.refused() == "ACCOUNT_PAUSED"
    assert vip.status()["limit"] == 0


class EvalDown(fakeredis.FakeAsyncRedis):
    """Redis that answers reads but fails the quota script, as in a failover."""

    async def eval(self, *_: Any) -> Any:
        raise RedisConnectionError("down")


def test_counts_on_postgresql_when_redis_fails(vip: Learner, redis_server: fakeredis.FakeServer) -> None:
    vip.take_many(4)
    down = EvalDown(server=redis_server)
    for _ in range(6):
        vip.take(redis=down)
    with pytest.raises(AppError) as caught:
        vip.take(redis=down)
    assert caught.value.code.value == "AUDIO_QUOTA_REACHED"
    assert vip.refused() == "AUDIO_QUOTA_REACHED"  # Redis is back, still counting the 6 taken without it
    assert vip.status()["used"] == 10


def test_a_unit_taken_while_redis_failed_comes_back_in_full(
    vip: Learner, redis_server: fakeredis.FakeServer
) -> None:
    taken_without_redis = vip.take(redis=EvalDown(server=redis_server))
    vip.take()
    vip.give_back(taken_without_redis)
    assert vip.status()["used"] == 1
    vip.take_many(9)
    assert vip.refused() == "AUDIO_QUOTA_REACHED"


def test_a_lost_counter_starts_from_the_logged_units(
    vip: Learner, redis_server: fakeredis.FakeServer
) -> None:
    vip.take_many(10)
    fakeredis.FakeRedis(server=redis_server).flushall()
    assert vip.refused() == "AUDIO_QUOTA_REACHED"


def test_quota_route(api: TestClient, vip: Learner) -> None:
    vip.take_many(2)
    body = api.get("/quota/audio", headers=vip.headers).json()
    assert (body["period"], body["used"], body["limit"], body["promo_credits"]) == ("day", 2, 10, 0)
    assert api.get("/quota/audio").status_code == 401

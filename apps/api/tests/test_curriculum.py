import asyncio
from typing import Any

import fakeredis
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.modules.auth.models import Role, User
from app.modules.curriculum import service
from app.modules.curriculum.models import Language, Level
from app.modules.curriculum.seed import load, seed_all
from tests.test_auth import auth, signup, sync_db

CARD = {"front": "hello", "back": "olá", "example": "Hello, Ana."}
URL = "/curriculum/en-US/A1/cards"


def admin_token(api: TestClient, db_url: str) -> str:
    token: str = signup(api).json()["session_token"]
    engine = sync_db(db_url)
    with engine.begin() as conn:
        conn.execute(update(User).values(role=Role.admin))
    engine.dispose()
    return token


def run_db(db_url: str, fn: Any) -> Any:
    async def go() -> Any:
        engine = create_async_engine(db_url)
        try:
            async with async_sessionmaker(engine, expire_on_commit=False)() as db:
                return await fn(db)
        finally:
            await engine.dispose()

    return asyncio.run(go())


def test_writes_and_reads_are_admin_only(api: TestClient) -> None:
    assert api.get(URL).status_code == 401
    token = signup(api).json()["session_token"]
    assert api.get(URL, headers=auth(token)).status_code == 403
    assert api.post(URL, json=CARD, headers=auth(token)).status_code == 403


def test_server_appends_position(api: TestClient, db_url: str) -> None:
    headers = auth(admin_token(api, db_url))
    first = api.post(URL, json=CARD, headers=headers).json()
    second = api.post(URL, json={**CARD, "front": "bye"}, headers=headers).json()
    assert (first["position"], second["position"]) == (1, 2)
    assert [c["front"] for c in api.get(URL, headers=headers).json()] == ["hello", "bye"]


def test_client_cannot_send_position_or_level(api: TestClient, db_url: str) -> None:
    headers = auth(admin_token(api, db_url))
    resp = api.post(URL, json={**CARD, "position": 1}, headers=headers)
    assert resp.status_code == 422
    card = api.post(URL, json=CARD, headers=headers).json()
    resp = api.patch(f"/curriculum/cards/{card['id']}", json={"level": "C2"}, headers=headers)
    assert resp.status_code == 422


def test_unknown_language_or_level_is_rejected(api: TestClient, db_url: str) -> None:
    headers = auth(admin_token(api, db_url))
    assert api.get("/curriculum/pt-BR/A1/cards", headers=headers).status_code == 422
    assert api.get("/curriculum/en-US/Z9/cards", headers=headers).status_code == 422


def test_reads_are_cached_and_edits_invalidate(
    api: TestClient, db_url: str, redis_server: fakeredis.FakeServer
) -> None:
    headers = auth(admin_token(api, db_url))
    card = api.post(URL, json=CARD, headers=headers).json()
    api.get(URL, headers=headers)
    assert fakeredis.FakeRedis(server=redis_server).ttl("curriculum:en-US:A1") > 0

    resp = api.patch(f"/curriculum/cards/{card['id']}", json={"back": "oi"}, headers=headers)
    assert resp.json()["back"] == "oi"
    assert api.get(URL, headers=headers).json()[0]["back"] == "oi"


def test_edit_unknown_card_is_404(api: TestClient, db_url: str) -> None:
    headers = auth(admin_token(api, db_url))
    resp = api.patch(
        "/curriculum/cards/00000000-0000-0000-0000-000000000000", json={"back": "x"}, headers=headers
    )
    assert resp.status_code == 404


def test_cached_read_falls_back_to_db_when_redis_is_down(db_url: str) -> None:
    server = fakeredis.FakeServer()
    redis = fakeredis.FakeAsyncRedis(server=server)
    run_db(db_url, lambda db: service.seed(db, Language.en_us, Level.A1, load(Language.en_us)[Level.A1]))
    server.connected = False
    cards = run_db(db_url, lambda db: service.level_cards(db, redis, Language.en_us, Level.A1))
    assert cards[0].front == "hello"


@pytest.mark.parametrize("level", [Level.A1, Level.A2])
def test_seed_has_cards_for_a1_and_a2(level: Level) -> None:
    assert len(load(Language.en_us)[level]) >= 20


def test_seed_is_idempotent(db_url: str) -> None:
    first = run_db(db_url, seed_all)
    assert first == sum(len(cards) for cards in load(Language.en_us).values())
    assert run_db(db_url, seed_all) == 0


def test_cards_by_ids_returns_only_the_requested_cards(db_url: str) -> None:
    run_db(db_url, seed_all)
    a1 = run_db(
        db_url, lambda db: service.level_cards(db, fakeredis.FakeAsyncRedis(), Language.en_us, Level.A1)
    )
    wanted = [a1[2].id, a1[0].id]
    cards = run_db(db_url, lambda db: service.cards_by_ids(db, wanted))
    assert [c.id for c in cards] == [a1[0].id, a1[2].id]

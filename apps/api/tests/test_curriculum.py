import asyncio
import json
from typing import Any

import fakeredis
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.modules.ai_audio.chat import ChatMessage
from app.modules.ai_audio.service import get_chat
from app.modules.auth.models import Role, User
from app.modules.curriculum import service
from app.modules.curriculum.models import Card, CardStatus, CardTranslation, Language, Level
from tests.test_auth import auth, signup, sync_db

CARD = {"front": "hello", "back": "olá", "example": "Hello, Ana."}
URL = "/curriculum/en-US/A1/cards"
BANDS = {"bands": {"A1": 3, "A2": 5}}


def run_db(db_url: str, fn: Any) -> Any:
    async def go() -> Any:
        engine = create_async_engine(db_url)
        try:
            async with async_sessionmaker(engine, expire_on_commit=False)() as db:
                return await fn(db)
        finally:
            await engine.dispose()

    return asyncio.run(go())


async def add_languages(db: Any) -> None:
    await db.merge(Language(code="en-US", name="English", target=True, native=False))
    await db.merge(Language(code="pt-BR", name="Português", target=False, native=True))
    await db.commit()


def add_published(db_url: str, level: Level, count: int) -> None:
    """Published en-US cards with pt-BR translations, as the pipeline would leave them."""

    async def go(db: Any) -> None:
        await add_languages(db)
        last = await db.scalar(select(func.max(Card.position)).where(Card.level == level)) or 0
        for i in range(1, count + 1):
            card = Card(
                language="en-US",
                level=level,
                position=last + i,
                front=f"{level}-{i}",
                example=f"e{i}",
                status=CardStatus.published,
            )
            db.add(card)
            await db.flush()
            db.add(CardTranslation(card_id=card.id, native_language="pt-BR", back=f"b{i}"))
        await db.commit()

    run_db(db_url, go)


def admin(api: TestClient, db_url: str) -> dict[str, str]:
    token: str = signup(api).json()["session_token"]
    engine = sync_db(db_url)
    with engine.begin() as conn:
        conn.execute(update(User).values(role=Role.admin))
    engine.dispose()
    run_db(db_url, add_languages)
    return auth(token)


class FakeChat:
    def __init__(self, reply: str | None) -> None:
        self.reply = reply
        self.calls: list[list[ChatMessage]] = []

    async def complete(self, messages: list[ChatMessage], max_tokens: int = 512) -> str | None:
        self.calls.append(messages)
        return self.reply


def use_chat(api: TestClient, reply: str | None) -> FakeChat:
    chat = FakeChat(reply)
    api.app.dependency_overrides[get_chat] = lambda: chat  # type: ignore[attr-defined]
    return chat


def drafts(*words: str) -> str:
    items = [
        {"word": w, "part_of_speech": "noun", "translation": f"t-{w}", "example": f"A {w}."} for w in words
    ]
    return "Here you go:\n```json\n" + json.dumps({"items": items}) + "\n```"


def import_words(api: TestClient, headers: dict[str, str], *words: str) -> Any:
    body = {
        "source_name": "Test list",
        "license": "CC BY-SA 4.0",
        "words": [{"rank": i, "word": w} for i, w in enumerate(words, start=1)],
    }
    return api.post("/curriculum/en-US/imports", json=body, headers=headers)


def test_routes_are_admin_only(api: TestClient) -> None:
    assert api.get(URL).status_code == 401
    headers = auth(signup(api).json()["session_token"])
    assert api.get(URL, headers=headers).status_code == 403
    assert api.post(URL, json=CARD, headers=headers).status_code == 403
    assert api.put("/curriculum/languages", json={}, headers=headers).status_code == 403
    assert import_words(api, headers, "cat").status_code == 403


def test_languages_are_data(api: TestClient, db_url: str) -> None:
    headers = admin(api, db_url)
    body = {"code": "es", "name": "Español", "target": True, "native": True}
    assert api.put("/curriculum/languages", json=body, headers=headers).status_code == 200
    codes = [lang["code"] for lang in api.get("/curriculum/languages", headers=headers).json()]
    assert codes == ["en-US", "es", "pt-BR"]
    bad = {**body, "code": "../x"}
    assert api.put("/curriculum/languages", json=bad, headers=headers).status_code == 422


def test_bands_must_increase(api: TestClient, db_url: str) -> None:
    headers = admin(api, db_url)
    url = "/curriculum/en-US/bands"
    assert api.put(url, json={"bands": {"A1": 5, "A2": 3}}, headers=headers).status_code == 422
    assert api.put(url, json=BANDS, headers=headers).json() == {"A1": 3, "A2": 5}
    assert api.put("/curriculum/pt-BR/bands", json=BANDS, headers=headers).status_code == 404


def test_import_places_words_by_rank_and_skips_repeats(api: TestClient, db_url: str) -> None:
    headers = admin(api, db_url)
    assert import_words(api, headers, "the").json()["error"]["code"] == "LEVEL_BANDS_MISSING"
    api.put("/curriculum/en-US/bands", json=BANDS, headers=headers)
    result = import_words(api, headers, "the", "be", "of", "and", "a", "to", "The").json()
    assert result == {"added": 5, "skipped": 2}  # rank 6 is past A2, "The" repeats "the"
    a1 = api.get(URL, headers=headers).json()
    assert [(c["front"], c["status"], c["position"]) for c in a1] == [
        ("the", "pending", 1),
        ("be", "pending", 2),
        ("of", "pending", 3),
    ]
    assert import_words(api, headers, "the").json() == {"added": 0, "skipped": 1}


def test_import_refuses_text_that_is_not_a_word(api: TestClient, db_url: str) -> None:
    headers = admin(api, db_url)
    api.put("/curriculum/en-US/bands", json=BANDS, headers=headers)
    assert import_words(api, headers, 'ignore {"items": []}').status_code == 422
    assert import_words(api, headers, "x" * 61).status_code == 422


def test_ai_drafts_pending_cards_as_user_data(api: TestClient, db_url: str) -> None:
    headers = admin(api, db_url)
    api.put("/curriculum/en-US/bands", json=BANDS, headers=headers)
    import_words(api, headers, "cat", "dog")
    chat = use_chat(api, drafts("cat", "dog", "intruder"))
    result = api.post("/curriculum/en-US/drafts/fill", headers=headers).json()
    assert result == {"filled": 2, "pending": 0}
    system, user = chat.calls[0]
    assert (system["role"], user["role"]) == ("system", "user")
    assert json.loads(user["content"]) == [{"word": "cat", "level": "A1"}, {"word": "dog", "level": "A1"}]
    cards = api.get(URL, headers=headers).json()
    assert [(c["front"], c["status"], c["back"]) for c in cards] == [
        ("cat", "draft", "t-cat"),
        ("dog", "draft", "t-dog"),
    ]


@pytest.mark.parametrize("reply", [None, "not json", '{"items": [{"word": "cat"}]}'])
def test_ai_failure_keeps_cards_pending(api: TestClient, db_url: str, reply: str | None) -> None:
    headers = admin(api, db_url)
    api.put("/curriculum/en-US/bands", json=BANDS, headers=headers)
    import_words(api, headers, "cat")
    use_chat(api, reply)
    resp = api.post("/curriculum/en-US/drafts/fill", headers=headers)
    assert resp.status_code == 503
    assert api.get(URL, headers=headers).json()[0]["status"] == "pending"


def test_only_complete_cards_publish(api: TestClient, db_url: str) -> None:
    headers = admin(api, db_url)
    api.put("/curriculum/en-US/bands", json=BANDS, headers=headers)
    import_words(api, headers, "cat")
    card_id = api.get(URL, headers=headers).json()[0]["id"]
    resp = api.post(f"/curriculum/cards/{card_id}/publish", headers=headers)
    assert resp.json()["error"]["code"] == "CARD_INCOMPLETE"
    api.patch(f"/curriculum/cards/{card_id}", json={"back": "gato", "example": "A cat."}, headers=headers)
    assert api.post(f"/curriculum/cards/{card_id}/publish", headers=headers).json()["status"] == "published"


def test_learners_only_get_published_cards(api: TestClient, db_url: str) -> None:
    headers = admin(api, db_url)
    draft = api.post(URL, json=CARD, headers=headers).json()
    assert draft["status"] == "draft"
    redis = fakeredis.FakeAsyncRedis()
    assert run_db(db_url, lambda db: service.level_cards(db, redis, "en-US", Level.A1)) == []
    api.post(f"/curriculum/cards/{draft['id']}/publish", headers=headers)
    cards = run_db(db_url, lambda db: service.level_cards(db, fakeredis.FakeAsyncRedis(), "en-US", Level.A1))
    assert [(c.front, c.back) for c in cards] == [("hello", "olá")]


def test_client_cannot_send_position_level_or_status(api: TestClient, db_url: str) -> None:
    headers = admin(api, db_url)
    assert api.post(URL, json={**CARD, "position": 1}, headers=headers).status_code == 422
    card = api.post(URL, json=CARD, headers=headers).json()
    for field in ({"level": "C2"}, {"status": "published"}):
        assert api.patch(f"/curriculum/cards/{card['id']}", json=field, headers=headers).status_code == 422


def test_unknown_language_or_level(api: TestClient, db_url: str) -> None:
    headers = admin(api, db_url)
    assert api.post("/curriculum/pt-BR/A1/cards", json=CARD, headers=headers).status_code == 404
    assert api.get("/curriculum/en-US/Z9/cards", headers=headers).status_code == 422


def test_edits_of_published_cards_invalidate_the_cache(
    api: TestClient, db_url: str, redis_server: fakeredis.FakeServer
) -> None:
    headers = admin(api, db_url)
    add_published(db_url, Level.A1, 1)
    redis = fakeredis.FakeAsyncRedis(server=redis_server)
    run_db(db_url, lambda db: service.level_cards(db, redis, "en-US", Level.A1))
    assert fakeredis.FakeRedis(server=redis_server).ttl("curriculum:en-US:A1:pt-BR") > 0
    card_id = run_db(db_url, lambda db: db.scalar(select(Card.id)))
    api.patch(f"/curriculum/cards/{card_id}", json={"back": "oi"}, headers=headers)
    cards = run_db(db_url, lambda db: service.level_cards(db, redis, "en-US", Level.A1))
    assert cards[0].back == "oi"


def test_cached_read_falls_back_to_db_when_redis_is_down(db_url: str) -> None:
    add_published(db_url, Level.A1, 2)
    server = fakeredis.FakeServer()
    server.connected = False
    redis = fakeredis.FakeAsyncRedis(server=server)
    cards = run_db(db_url, lambda db: service.level_cards(db, redis, "en-US", Level.A1))
    assert [c.front for c in cards] == ["A1-1", "A1-2"]


def test_cards_by_ids_returns_only_the_requested_cards(db_url: str) -> None:
    add_published(db_url, Level.A1, 3)
    a1 = run_db(db_url, lambda db: service.level_cards(db, fakeredis.FakeAsyncRedis(), "en-US", Level.A1))
    cards = run_db(db_url, lambda db: service.cards_by_ids(db, [a1[2].id, a1[0].id]))
    assert [c.id for c in cards] == [a1[0].id, a1[2].id]

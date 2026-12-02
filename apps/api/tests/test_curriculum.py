import asyncio
import json
from typing import Any

import fakeredis
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.modules.ai_audio.chat import ChatMessage, Completion
from app.modules.ai_audio.service import get_chat
from app.modules.auth.models import Role, User
from app.modules.curriculum import service
from app.modules.curriculum.models import Card, CardStatus, CardTranslation, Language, Level
from tests.test_auth import auth, signup, sync_db

CARD = {"front": "hello", "back": "olá", "example": "Hello, Ana.", "example_back": "Olá, Ana."}
URL = "/curriculum/en-US/A1/cards"
BANDS = {"bands": {"A1": 3, "A2": 5}}
WIDE = {"bands": {"A1": 10, "A2": 20}}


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
            db.add(
                CardTranslation(card_id=card.id, native_language="pt-BR", back=f"b{i}", example_back=f"eb{i}")
            )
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
    """Answers each call with the next reply: the draft first, then the review."""

    def __init__(self, *replies: str | None) -> None:
        self.replies = list(replies)
        self.calls: list[list[ChatMessage]] = []
        self.tiers: list[str] = []

    async def complete(
        self, messages: list[ChatMessage], max_tokens: int = 512, tier: str = "main"
    ) -> str | None:
        self.calls.append(messages)
        self.tiers.append(tier)
        return self.replies.pop(0) if self.replies else None

    async def reply(
        self, messages: list[ChatMessage], max_tokens: int = 512, tier: str = "main"
    ) -> Completion | None:
        text = await self.complete(messages, max_tokens, tier)
        return None if text is None else Completion(text, f"fake-{tier}", 100, 50, 150)


def use_chat(api: TestClient, *replies: str | None) -> FakeChat:
    chat = FakeChat(*replies)
    api.app.dependency_overrides[get_chat] = lambda: chat  # type: ignore[attr-defined]
    return chat


@pytest.fixture
def no_sample(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(service, "SAMPLE_RATE", 0.0)


def draft(word: str, **changes: Any) -> dict[str, Any]:
    return {
        "word": word,
        "lemma": word,
        "part_of_speech": "noun",
        "translation": f"t-{word}",
        "example": f"A {word}.",
        "example_translation": f"Um t-{word}.",
        "usage_note": None,
        **changes,
    }


def drafts(*words: str | dict[str, Any]) -> str:
    items = [w if isinstance(w, dict) else draft(w) for w in words]
    return "Here you go:\n```json\n" + json.dumps({"items": items}) + "\n```"


def verdicts(*words: str, bad: dict[str, str] | None = None) -> str:
    bad = bad or {}
    return json.dumps({"items": [{"word": w, "ok": w not in bad, "reason": bad.get(w)} for w in words]})


def fill(api: TestClient, headers: dict[str, str]) -> Any:
    return api.post("/curriculum/en-US/drafts/fill", headers=headers)


def import_words(api: TestClient, headers: dict[str, str], *words: str) -> Any:
    body = {
        "source_name": "Test list",
        "license": "CC BY-SA 4.0",
        "words": [{"rank": i, "word": w} for i, w in enumerate(words, start=1)],
    }
    return api.post("/curriculum/en-US/imports", json=body, headers=headers)


def test_routes_are_admin_only(api: TestClient) -> None:
    assert api.get(URL).status_code == 401
    assert api.get("/curriculum/en-US/bands").status_code == 401
    headers = auth(signup(api).json()["session_token"])
    assert api.get(URL, headers=headers).status_code == 403
    assert api.get("/curriculum/en-US/bands", headers=headers).status_code == 403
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
    assert api.get(url, headers=headers).json() == {}
    assert api.get("/curriculum/pt-BR/bands", headers=headers).status_code == 404
    assert api.put(url, json={"bands": {"A1": 5, "A2": 3}}, headers=headers).status_code == 422
    assert api.put(url, json=BANDS, headers=headers).json() == {"A1": 3, "A2": 5}
    assert api.get(url, headers=headers).json() == {"A1": 3, "A2": 5}
    assert api.put("/curriculum/pt-BR/bands", json=BANDS, headers=headers).status_code == 404

    # Partial updates must remain strictly increasing against already stored bands.
    out_of_order = api.put(url, json={"bands": {"A1": 10}}, headers=headers)
    assert out_of_order.status_code == 422
    assert out_of_order.json()["error"]["code"] == "VALIDATION_ERROR"
    equal_rank = api.put(url, json={"bands": {"A1": 5}}, headers=headers)
    assert equal_rank.status_code == 422
    assert equal_rank.json()["error"]["code"] == "VALIDATION_ERROR"
    assert api.get(url, headers=headers).json() == {"A1": 3, "A2": 5}

    assert api.put(url, json={"bands": {"A1": 4}}, headers=headers).json() == {"A1": 4, "A2": 5}
    assert api.put(url, json={"bands": {"B1": 12}}, headers=headers).json() == {
        "A1": 4,
        "A2": 5,
        "B1": 12,
    }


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
    assert import_words(api, headers, "नमस्ते").json() == {"added": 1, "skipped": 0}
    assert import_words(api, headers, 'ignore {"items": []}').status_code == 422
    assert import_words(api, headers, "x" * 61).status_code == 422


def test_ai_drafts_and_checks_pending_cards_as_user_data(
    api: TestClient, db_url: str, no_sample: None
) -> None:
    headers = admin(api, db_url)
    api.put("/curriculum/en-US/bands", json=BANDS, headers=headers)
    import_words(api, headers, "cat", "dog")
    have = draft("dog", usage_note="Não use para idade.")
    chat = use_chat(api, drafts("cat", have, "intruder"), verdicts("cat", "dog"))
    assert fill(api, headers).json() == {"filled": 2, "flagged": 0, "pending": 0}
    assert chat.tiers == ["draft", "draft"]
    for system, user in chat.calls:
        assert (system["role"], user["role"]) == ("system", "user")
    sent = json.loads(chat.calls[0][1]["content"])
    assert sent == [{"word": "cat", "level": "A1"}, {"word": "dog", "level": "A1"}]
    assert [c["word"] for c in json.loads(chat.calls[1][1]["content"])] == ["cat", "dog"]
    cards = api.get(URL, headers=headers).json()
    assert [(c["front"], c["status"], c["back"], c["example_back"], c["usage_note"]) for c in cards] == [
        ("cat", "draft", "t-cat", "Um t-cat.", None),
        ("dog", "draft", "t-dog", "Um t-dog.", "Não use para idade."),
    ]


@pytest.mark.parametrize(
    "replies",
    [
        (None,),
        ("not json",),
        ('{"items": [{"word": "cat"}]}',),
        (drafts("cat"), None),
        (drafts("cat"), "not json"),
    ],
)
def test_ai_failure_keeps_cards_pending(
    api: TestClient, db_url: str, replies: tuple[str | None, ...]
) -> None:
    headers = admin(api, db_url)
    api.put("/curriculum/en-US/bands", json=BANDS, headers=headers)
    import_words(api, headers, "cat")
    use_chat(api, *replies)
    assert fill(api, headers).status_code == 503
    assert api.get(URL, headers=headers).json()[0]["status"] == "pending"


def test_checks_flag_what_needs_an_admin(api: TestClient, db_url: str, no_sample: None) -> None:
    headers = admin(api, db_url)
    api.put("/curriculum/en-US/bands", json=WIDE, headers=headers)
    import_words(api, headers, "cat", "dog", "went", "bird", "fish", "ant")
    use_chat(
        api,
        drafts(
            "cat",
            draft("dog", example="A puppy."),
            draft("went", lemma="go"),
            "bird",
            draft("fish", example_translation="Veja http://x.io"),
            "ant",
        ),
        verdicts("cat", "dog", "went", "bird", "fish", bad={"bird": "unnatural example"}),
    )
    assert fill(api, headers).json() == {"filled": 6, "flagged": 5, "pending": 0}
    flags = {c["front"]: (c["flag"], c["flag_note"]) for c in api.get(URL, headers=headers).json()}
    assert flags == {
        "cat": (None, None),
        "dog": ("check", "the example does not contain the word"),
        "went": ("inflected", "form of go"),
        "bird": ("ai_review", "unnatural example"),
        "fish": ("check", "link or markup in the text"),
        "ant": ("ai_review", "no verdict"),
    }


def test_a_sample_of_clean_drafts_goes_to_an_admin(
    api: TestClient, db_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(service, "SAMPLE_RATE", 1.0)
    headers = admin(api, db_url)
    api.put("/curriculum/en-US/bands", json=BANDS, headers=headers)
    import_words(api, headers, "cat")
    use_chat(api, drafts("cat"), verdicts("cat"))
    assert fill(api, headers).json()["flagged"] == 1
    assert api.get(URL, headers=headers).json()[0]["flag"] == "sample"


def test_bulk_publish_skips_flagged_drafts(api: TestClient, db_url: str, no_sample: None) -> None:
    headers = admin(api, db_url)
    api.put("/curriculum/en-US/bands", json=WIDE, headers=headers)
    import_words(api, headers, "cat", "dog", "went")
    use_chat(api, drafts("cat", "dog", draft("went", lemma="go")), verdicts("cat", "dog", "went"))
    fill(api, headers)
    assert api.post("/curriculum/en-US/A1/publish", headers=headers).json() == {"published": 2, "flagged": 1}
    redis = fakeredis.FakeAsyncRedis()
    learner = run_db(db_url, lambda db: service.level_cards(db, redis, "en-US", Level.A1))
    assert [(c.front, c.example_back) for c in learner] == [("cat", "Um t-cat."), ("dog", "Um t-dog.")]
    assert api.post("/curriculum/en-US/A1/publish", headers=headers).json() == {"published": 0, "flagged": 1}

    went = next(c for c in api.get(URL, headers=headers).json() if c["front"] == "went")
    published = api.post(f"/curriculum/cards/{went['id']}/publish", headers=headers).json()
    assert (published["status"], published["flag"]) == ("published", None)


def test_dropped_card_is_never_published_or_imported_again(api: TestClient, db_url: str) -> None:
    headers = admin(api, db_url)
    api.put("/curriculum/en-US/bands", json=BANDS, headers=headers)
    import_words(api, headers, "went")
    card_id = api.get(URL, headers=headers).json()[0]["id"]
    assert api.post(f"/curriculum/cards/{card_id}/drop", headers=headers).json()["status"] == "dropped"
    assert api.post(f"/curriculum/cards/{card_id}/publish", headers=headers).status_code == 409
    assert import_words(api, headers, "went").json() == {"added": 0, "skipped": 1}

    live = api.post(URL, json=CARD, headers=headers).json()
    api.post(f"/curriculum/cards/{live['id']}/publish", headers=headers)
    assert api.post(f"/curriculum/cards/{live['id']}/drop", headers=headers).status_code == 409


def test_learner_reports_a_published_card(api: TestClient, db_url: str) -> None:
    headers = admin(api, db_url)
    unpublished = api.post(URL, json=CARD, headers=headers).json()
    live = api.post(URL, json={**CARD, "front": "bye", "example": "Bye, Ana."}, headers=headers).json()
    api.post(f"/curriculum/cards/{live['id']}/publish", headers=headers)
    report = f"/curriculum/cards/{live['id']}/report"
    assert api.post(report).status_code == 401

    learner = auth(signup(api, email="bia@example.com").json()["session_token"])
    assert api.post(f"/curriculum/cards/{unpublished['id']}/report", headers=learner).status_code == 404
    assert api.post(report, headers=learner).status_code == 204
    flagged = api.get(URL, params={"flagged": True}, headers=headers).json()
    assert [(c["front"], c["status"], c["flag"]) for c in flagged] == [("bye", "published", "reported")]
    for _ in range(19):  # 20 reports a day are allowed
        api.post(report, headers=learner)
    assert api.post(report, headers=learner).status_code == 429


def test_only_complete_cards_publish(api: TestClient, db_url: str) -> None:
    headers = admin(api, db_url)
    api.put("/curriculum/en-US/bands", json=BANDS, headers=headers)
    import_words(api, headers, "cat")
    card_id = api.get(URL, headers=headers).json()[0]["id"]
    resp = api.post(f"/curriculum/cards/{card_id}/publish", headers=headers)
    assert resp.json()["error"]["code"] == "CARD_INCOMPLETE"
    api.patch(f"/curriculum/cards/{card_id}", json={"back": "gato", "example": "A cat."}, headers=headers)
    resp = api.post(f"/curriculum/cards/{card_id}/publish", headers=headers)
    assert resp.json()["error"]["code"] == "CARD_INCOMPLETE"  # the sentence has no translation yet
    api.patch(f"/curriculum/cards/{card_id}", json={"example_back": "Um gato."}, headers=headers)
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


def test_patch_clears_nullable_fields_and_rejects_null_required_fields(api: TestClient, db_url: str) -> None:
    headers = admin(api, db_url)
    created = api.post(
        URL,
        json={**CARD, "usage_note": "Greeting", "part_of_speech": "interjection"},
        headers=headers,
    ).json()
    card_url = f"/curriculum/cards/{created['id']}"

    # Clearing nullable fields preserves omitted fields.
    cleared = api.patch(
        card_url,
        json={"usage_note": None, "part_of_speech": None},
        headers=headers,
    )
    assert cleared.status_code == 200
    body = cleared.json()
    assert body["usage_note"] is None
    assert body["part_of_speech"] is None
    assert (body["front"], body["back"], body["example"], body["example_back"]) == (
        CARD["front"],
        CARD["back"],
        CARD["example"],
        CARD["example_back"],
    )

    # Required non-nullable fields cannot be set to null.
    for field in ("front", "back", "example", "example_back"):
        assert api.patch(card_url, json={field: None}, headers=headers).status_code == 422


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

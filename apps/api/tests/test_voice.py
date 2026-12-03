import io
from collections.abc import Callable
from typing import Any

import fakeredis
import pytest
from botocore.exceptions import ClientError
from botocore.response import StreamingBody
from botocore.stub import Stubber
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update

import app.modules.quota.service
from app.core.breaker import CircuitBreaker
from app.core.error_codes import ErrorCode
from app.core.errors import AppError
from app.core.storage import Storage
from app.modules.ai_audio.models import AIUsage, AudioAsset
from app.modules.ai_audio.service import get_speech
from app.modules.ai_audio.speech import NoSpeech, PollySpeech
from app.modules.ai_audio.voice import SPOKEN_MAX, _cut
from app.modules.auth.models import Role, User
from app.modules.billing.models import PlanTier
from app.modules.curriculum.models import Card, Level
from tests.test_audio import BUCKET
from tests.test_auth import auth, signup, sync_db
from tests.test_billing import member
from tests.test_curriculum import FakeChat, add_published, use_chat

MP3 = b"ID3fake"


class FakeSpeech:
    enabled = True

    def __init__(self, fail_after: int | None = None, on_speak: Callable[[str], None] | None = None) -> None:
        self.spoken: list[tuple[str, str]] = []
        self.fail_after = fail_after
        self.on_speak = on_speak

    async def synthesize(self, text: str, language: str) -> bytes | None:
        if self.fail_after is not None and len(self.spoken) >= self.fail_after:
            return None
        self.spoken.append((text, language))
        if self.on_speak is not None:
            self.on_speak(text)
        return MP3


class BrokenSpeech:
    enabled = True

    async def synthesize(self, text: str, language: str) -> bytes | None:
        raise RuntimeError("unexpected")


@pytest.fixture
def stored(monkeypatch: pytest.MonkeyPatch) -> dict[str, bytes]:
    files: dict[str, bytes] = {}

    async def put(_: Storage, key: str, data: bytes, content_type: str) -> None:
        files[key] = data

    monkeypatch.setattr(Storage, "put", put)
    return files


@pytest.fixture
def api(make_api: Any, stored: dict[str, bytes]) -> TestClient:
    client: TestClient = make_api(**BUCKET)
    return client


def use_speech(api: TestClient, speech: Any) -> Any:
    api.app.dependency_overrides[get_speech] = lambda: speech  # type: ignore[attr-defined]
    return speech


@pytest.fixture
def learner(api: TestClient, db_url: str, redis_server: fakeredis.FakeServer) -> dict[str, str]:
    add_published(db_url, Level.A1, 12)
    headers = member(api, db_url)
    cache = fakeredis.FakeRedis(server=redis_server)
    for key in cache.scan_iter("user:*:entitlement"):  # member() wrote the VIP row after sign-up cached Free
        cache.delete(key)
    return headers


def tutor_reply(api: TestClient, headers: dict[str, str], *replies: str | None) -> tuple[str, FakeChat]:
    card = api.get("/srs/en-US/today", headers=headers).json()["new"][0]
    chat = use_chat(api, *replies)
    resp = api.post(f"/feed/cards/{card['card_id']}/messages", json={"text": "How?"}, headers=headers)
    assert resp.status_code == 201, resp.text
    return str(resp.json()["reply"]["id"]), chat


def speak(api: TestClient, headers: dict[str, str], message_id: str) -> Any:
    return api.post(f"/audio/tutor/{message_id}", headers=headers)


def quota_used(api: TestClient, headers: dict[str, str]) -> int:
    used: int = api.get("/quota/audio", headers=headers).json()["used"]
    return used


def count(db_url: str, model: Any) -> int:
    engine = sync_db(db_url)
    with engine.connect() as conn:
        value = conn.execute(select(func.count()).select_from(model)).scalar_one()
    engine.dispose()
    return int(value)


# ---------- dynamic audio of a tutor reply ----------


def test_a_reply_is_spoken_once_and_charged_once(
    api: TestClient, learner: dict[str, str], stored: dict[str, bytes]
) -> None:
    message_id, _ = tutor_reply(api, learner, "Use it for a happy accident.")
    speech = use_speech(api, FakeSpeech())
    first = speak(api, learner, message_id)
    assert first.status_code == 200, first.text
    assert first.headers["cache-control"] == "private, no-store"
    assert speech.spoken == [("Use it for a happy accident.", "pt-BR")]  # the tutor answers in pt-BR
    assert quota_used(api, learner) == 1
    (key,) = stored
    assert key.startswith("users/") and stored[key] == MP3

    again = speak(api, learner, message_id)
    assert again.json()["audio_asset_id"] == first.json()["audio_asset_id"]
    assert len(speech.spoken) == 1
    assert quota_used(api, learner) == 1


def test_a_long_reply_is_summarized_before_it_is_spoken(
    api: TestClient, learner: dict[str, str], db_url: str
) -> None:
    long = "This word means a happy accident. " * 20
    message_id, chat = tutor_reply(api, learner, long, "A happy accident, said in one short sentence.")
    speech = use_speech(api, FakeSpeech())
    assert speak(api, learner, message_id).status_code == 200
    assert speech.spoken == [("A happy accident, said in one short sentence.", "pt-BR")]
    assert chat.tiers[-1] == "draft"
    engine = sync_db(db_url)
    with engine.connect() as conn:
        features = sorted(conn.execute(select(AIUsage.feature)).scalars())
    engine.dispose()
    assert [f.value for f in features] == ["speech", "tutor"]


def test_without_a_summary_the_reply_is_cut(api: TestClient, learner: dict[str, str]) -> None:
    long = "This word means a happy accident. " * 20
    message_id, _ = tutor_reply(api, learner, long, None)
    speech = use_speech(api, FakeSpeech())
    assert speak(api, learner, message_id).status_code == 200
    ((spoken, _),) = speech.spoken
    assert len(spoken) <= SPOKEN_MAX
    assert spoken.endswith("accident.")


def test_failed_voice_gives_the_unit_back(api: TestClient, learner: dict[str, str], db_url: str) -> None:
    message_id, _ = tutor_reply(api, learner, "Short answer.")
    use_speech(api, FakeSpeech(fail_after=0))
    resp = speak(api, learner, message_id)
    assert (resp.status_code, resp.json()["error"]["code"]) == (503, "AI_UNAVAILABLE")
    assert quota_used(api, learner) == 0
    assert count(db_url, AudioAsset) == 0


def test_an_unexpected_failure_gives_the_unit_back(api: TestClient, learner: dict[str, str]) -> None:
    message_id, _ = tutor_reply(api, learner, "Short answer.")
    use_speech(api, BrokenSpeech())
    with pytest.raises(RuntimeError):
        speak(api, learner, message_id)
    assert quota_used(api, learner) == 0


def test_no_summary_is_paid_once_the_quota_is_used_up(
    api: TestClient, learner: dict[str, str], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(app.modules.quota.service, "AUDIO_LIMIT", {"vip": 1, "free": 1})
    first, _ = tutor_reply(api, learner, "One.")
    second, chat = tutor_reply(api, learner, "This word means a happy accident. " * 20, "A summary.")
    use_speech(api, FakeSpeech())
    assert speak(api, learner, first).status_code == 200
    assert speak(api, learner, second).json()["error"]["code"] == "AUDIO_QUOTA_REACHED"
    assert "draft" not in chat.tiers


def test_voice_off_answers_503_before_charging(api: TestClient, learner: dict[str, str]) -> None:
    message_id, _ = tutor_reply(api, learner, "Short answer.")
    use_speech(api, NoSpeech())
    assert speak(api, learner, message_id).json()["error"]["code"] == "AUDIO_DISABLED"
    assert quota_used(api, learner) == 0


def test_voice_off_still_plays_audio_already_made(api: TestClient, learner: dict[str, str]) -> None:
    message_id, _ = tutor_reply(api, learner, "Short answer.")
    use_speech(api, FakeSpeech())
    made = speak(api, learner, message_id).json()
    use_speech(api, NoSpeech())
    again = speak(api, learner, message_id)
    assert again.status_code == 200
    assert again.json()["audio_asset_id"] == made["audio_asset_id"]
    assert quota_used(api, learner) == 1


def test_only_the_learners_own_tutor_replies(api: TestClient, learner: dict[str, str], db_url: str) -> None:
    card = api.get("/srs/en-US/today", headers=learner).json()["new"][0]
    use_chat(api, "Short answer.")
    resp = api.post(f"/feed/cards/{card['card_id']}/messages", json={"text": "How?"}, headers=learner)
    question_id, reply_id = resp.json()["question"]["id"], resp.json()["reply"]["id"]
    use_speech(api, FakeSpeech())
    assert speak(api, learner, question_id).status_code == 404
    other = member(api, db_url, email="bruno@example.com")
    assert speak(api, other, reply_id).status_code == 404
    assert api.post(f"/audio/tutor/{reply_id}").status_code == 401


def test_quota_limits_dynamic_audio(
    api: TestClient, learner: dict[str, str], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(app.modules.quota.service, "AUDIO_LIMIT", {"vip": 1, "free": 1})
    first, _ = tutor_reply(api, learner, "One.")
    second, _ = tutor_reply(api, learner, "Two.")
    use_speech(api, FakeSpeech())
    assert speak(api, learner, first).status_code == 200
    resp = speak(api, learner, second)
    assert (resp.status_code, resp.json()["error"]["code"]) == (429, "AUDIO_QUOTA_REACHED")


# ---------- catalog audio ----------


@pytest.fixture
def boss(api: TestClient, db_url: str) -> dict[str, str]:
    token = signup(api, email="boss@example.com", ip="boss").json()["session_token"]
    engine = sync_db(db_url)
    with engine.begin() as conn:
        conn.execute(update(User).where(User.email == "boss@example.com").values(role=Role.admin))
    engine.dispose()
    return auth(token)


FILL = "/audio/catalog/en-US/A1/fill"


def test_catalog_audio_is_filled_in_batches_without_quota(
    api: TestClient, learner: dict[str, str], boss: dict[str, str], stored: dict[str, bytes]
) -> None:
    speech = use_speech(api, FakeSpeech())
    assert api.post(FILL, headers=boss).json() == {"filled": 10, "remaining": 2}
    assert ("A1-1", "en-US") in speech.spoken and ("e1", "en-US") in speech.spoken
    assert all(key.startswith("catalog/") for key in stored)
    assert api.post(FILL, headers=boss).json() == {"filled": 2, "remaining": 0}
    assert api.post(FILL, headers=boss).json() == {"filled": 0, "remaining": 0}

    card = api.get("/srs/en-US/today", headers=learner).json()["new"][0]
    assert card["audio_asset_id"] and card["example_audio_asset_id"]
    assert api.get(f"/audio/{card['audio_asset_id']}", headers=learner).status_code == 200
    assert quota_used(api, learner) == 0
    assert api.post(FILL, headers=learner).status_code == 403


def test_catalog_fill_keeps_what_was_done_when_the_voice_fails(
    api: TestClient, learner: dict[str, str], boss: dict[str, str]
) -> None:
    use_speech(api, FakeSpeech(fail_after=5))  # 2 cards and the 3rd word; its example fails
    assert api.post(FILL, headers=boss).json() == {"filled": 2, "remaining": 10}
    use_speech(api, FakeSpeech(fail_after=0))
    assert api.post(FILL, headers=boss).json()["error"]["code"] == "AI_UNAVAILABLE"


def test_a_failed_upload_keeps_the_cards_already_done(
    api: TestClient, boss: dict[str, str], learner: dict[str, str], monkeypatch: pytest.MonkeyPatch
) -> None:
    files: list[str] = []

    async def put(_: Storage, key: str, data: bytes, content_type: str) -> None:
        if len(files) == 4:  # word and example of 2 cards
            raise AppError(ErrorCode.STORAGE_UNAVAILABLE)
        files.append(key)

    monkeypatch.setattr(Storage, "put", put)
    use_speech(api, FakeSpeech())
    assert api.post(FILL, headers=boss).json() == {"filled": 2, "remaining": 10}
    assert api.post(FILL, headers=boss).json()["error"]["code"] == "STORAGE_UNAVAILABLE"


def test_a_card_edited_during_the_fill_gets_no_stale_audio(
    api: TestClient, boss: dict[str, str], learner: dict[str, str], db_url: str
) -> None:
    def edit(text: str) -> None:
        if text == "A1-1":
            engine = sync_db(db_url)
            with engine.begin() as conn:
                conn.execute(update(Card).where(Card.front == "A1-1").values(front="A1-1 edited"))
            engine.dispose()

    speech = use_speech(api, FakeSpeech(on_speak=edit))
    assert api.post(FILL, headers=boss).json() == {"filled": 9, "remaining": 3}
    assert api.post(FILL, headers=boss).json() == {"filled": 3, "remaining": 0}
    assert ("A1-1 edited", "en-US") in speech.spoken


def test_editing_the_text_drops_its_audio_and_the_next_fill_speaks_it(
    api: TestClient, boss: dict[str, str], learner: dict[str, str]
) -> None:
    speech = use_speech(api, FakeSpeech())
    api.post(FILL, headers=boss)
    api.post(FILL, headers=boss)
    card = api.get("/srs/en-US/today", headers=learner).json()["new"][0]
    old_audio, url = card["audio_asset_id"], f"/curriculum/cards/{card['card_id']}"
    assert api.patch(url, json={"front": "renamed"}, headers=boss).status_code == 200
    assert api.patch(url, json={"back": "x"}, headers=boss).status_code == 200  # not spoken: audio stays
    assert api.post(FILL, headers=boss).json() == {"filled": 1, "remaining": 0}
    assert ("renamed", "en-US") in speech.spoken
    today = api.get("/srs/en-US/today", headers=learner).json()["new"]
    again = next(c for c in today if c["card_id"] == card["card_id"])
    assert again["audio_asset_id"] and again["audio_asset_id"] != old_audio


# ---------- pieces ----------


def test_cut_ends_at_a_sentence_or_a_word() -> None:
    assert _cut("Short.") == "Short."
    text = "First sentence is here. " * 20
    assert _cut(text).endswith("here.") and len(_cut(text)) <= SPOKEN_MAX
    words = "word " * 100
    assert len(_cut(words)) <= SPOKEN_MAX and not _cut(words).endswith(" ")


def test_breaker_opens_after_failures_and_tries_again_later() -> None:
    now = [0.0]
    breaker = CircuitBreaker(threshold=2, cooldown_seconds=30, clock=lambda: now[0])
    breaker.record(False)
    assert breaker.allow()
    breaker.record(False)
    assert not breaker.allow()
    now[0] = 30
    assert breaker.allow()
    assert not breaker.allow()  # one probe at a time
    now[0] = 60
    assert breaker.allow()  # the probe never recorded: another one after a cooldown
    breaker.record(True)
    breaker.record(False)
    assert breaker.allow()


def polly() -> tuple[PollySpeech, Stubber]:
    speech = PollySpeech("us-east-1", "AKIDTEST", "secret")
    return speech, Stubber(speech._client)


def test_polly_uses_the_neural_voice_of_the_language() -> None:
    import asyncio

    speech, stub = polly()
    body = StreamingBody(io.BytesIO(MP3), len(MP3))
    expected = {
        "Engine": "neural",
        "OutputFormat": "mp3",
        "TextType": "text",
        "Text": "Olá",
        "VoiceId": "Camila",
        "LanguageCode": "pt-BR",
    }
    stub.add_response("synthesize_speech", {"AudioStream": body}, expected)
    with stub:
        assert asyncio.run(speech.synthesize("Olá", "pt-BR")) == MP3
        assert asyncio.run(speech.synthesize("Hallo", "xx-XX")) is None  # no voice: no call


def test_polly_failure_returns_none_and_opens_the_breaker() -> None:
    import asyncio

    class Failing:
        calls = 0

        def synthesize_speech(self, **_: Any) -> Any:
            self.calls += 1
            raise ClientError({"Error": {"Code": "ServiceFailure"}}, "SynthesizeSpeech")

    speech, _ = polly()
    failing = Failing()
    speech._client = failing
    for _ in range(6):
        assert asyncio.run(speech.synthesize("Hi", "en-US")) is None
    assert failing.calls == 5  # the 6th call never reached Polly


def test_free_learner_uses_the_weekly_quota(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 6)
    headers = member(api, db_url, plan=PlanTier.free)
    message_id, _ = tutor_reply(api, headers, "Short answer.")
    use_speech(api, FakeSpeech())
    assert speak(api, headers, message_id).status_code == 200
    assert api.get("/quota/audio", headers=headers).json()["period"] == "week"

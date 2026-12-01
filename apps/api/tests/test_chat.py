import asyncio
import json

import httpx
import pytest

from app.modules.ai_audio import chat
from app.modules.ai_audio.chat import ChatMessage, ChatModel
from tests.conftest import make_settings

MESSAGES: list[ChatMessage] = [{"role": "user", "content": "hi"}]


def ok_body(text: str = "hello") -> dict[str, object]:
    return {"choices": [{"message": {"role": "assistant", "content": text}}]}


@pytest.fixture(autouse=True)
def no_sleep(monkeypatch: pytest.MonkeyPatch) -> None:
    async def instant(_: float) -> None:
        return None

    monkeypatch.setattr(chat.asyncio, "sleep", instant)


def run(
    responses: list[httpx.Response | Exception], **settings: object
) -> tuple[str | None, list[httpx.Request]]:
    seen: list[httpx.Request] = []
    queue = list(responses)

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        item = queue.pop(0)
        if isinstance(item, Exception):
            raise item
        return item

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    model = ChatModel(make_settings(**settings), client=client)
    return asyncio.run(model.complete(MESSAGES)), seen


def test_success_sends_model_and_key_from_settings() -> None:
    result, seen = run([httpx.Response(200, json=ok_body())], llm_api_key="k-123", llm_model="m-1")
    assert result == "hello"
    assert str(seen[0].url) == "http://127.0.0.1:11434/v1/chat/completions"
    assert seen[0].headers["authorization"] == "Bearer k-123"
    assert json.loads(seen[0].content)["model"] == "m-1"


def test_no_auth_header_without_key() -> None:
    _, seen = run([httpx.Response(200, json=ok_body())])
    assert "authorization" not in seen[0].headers


def test_retries_429_then_succeeds() -> None:
    result, seen = run([httpx.Response(429), httpx.Response(503), httpx.Response(200, json=ok_body("x"))])
    assert result == "x"
    assert len(seen) == 3


def test_gives_up_after_two_retries() -> None:
    result, seen = run([httpx.Response(500)] * 3)
    assert result is None
    assert len(seen) == 3


def test_transport_error_is_retried() -> None:
    result, seen = run([httpx.ConnectTimeout("t"), httpx.Response(200, json=ok_body())])
    assert result == "hello"
    assert len(seen) == 2


@pytest.mark.parametrize("status", [400, 401, 403, 404])
def test_client_errors_are_not_retried(status: int) -> None:
    result, seen = run([httpx.Response(status)])
    assert result is None
    assert len(seen) == 1


@pytest.mark.parametrize(
    "body",
    [{"choices": []}, {"nope": 1}, {"choices": [{"message": {"content": 5}}]}],
)
def test_unexpected_body_returns_none(body: dict[str, object]) -> None:
    result, _ = run([httpx.Response(200, json=body)])
    assert result is None

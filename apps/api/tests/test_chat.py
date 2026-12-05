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


def test_reveals_bug_answer_cut_by_the_token_limit_is_unusable() -> None:
    # A thinking model can spend the whole budget before answering; the text it returns is a fragment.
    cut = {"finish_reason": "length", "message": {"role": "assistant", "content": "Hello sig"}}
    result, _ = run([httpx.Response(200, json={"choices": [cut]})])
    assert result is None


def test_reveals_bug_gemini_thinks_away_the_whole_answer_budget() -> None:
    # Gemini 3 always thinks and its thinking counts against max_tokens; above minimal effort the
    # tutor's 400-token budget ends before the answer does.
    _, seen = run([httpx.Response(200, json=ok_body())], ai_provider="google")
    assert json.loads(seen[0].content)["reasoning_effort"] == "minimal"


@pytest.mark.parametrize("provider", ["groq", "ollama"])
def test_other_providers_get_no_reasoning_effort(provider: str) -> None:
    _, seen = run([httpx.Response(200, json=ok_body())], ai_provider=provider)
    assert "reasoning_effort" not in json.loads(seen[0].content)


def usage_body(prompt: int, completion: int) -> dict[str, object]:
    return ok_body() | {"usage": {"prompt_tokens": prompt, "completion_tokens": completion}}


def reply(
    responses: list[httpx.Response], tier: chat.Tier = "main", **settings: object
) -> chat.Completion | None:
    client = httpx.AsyncClient(transport=httpx.MockTransport(lambda _: responses.pop(0)))
    return asyncio.run(ChatModel(make_settings(**settings), client=client).reply(MESSAGES, tier=tier))


PRICES = {"llm_input_price": "0.05", "llm_output_price": "0.08"}


def test_reply_counts_tokens_and_cost_in_micro_usd() -> None:
    done = reply([httpx.Response(200, json=usage_body(1000, 500))], **PRICES)
    assert done == chat.Completion("hello", "test-model", 1000, 500, 90)  # 1000 * 0.05 + 500 * 0.08


def test_draft_tier_uses_the_draft_price() -> None:
    prices = PRICES | {
        "llm_draft_model": "small",
        "llm_draft_input_price": "0.01",
        "llm_draft_output_price": "0.02",
    }
    done = reply([httpx.Response(200, json=usage_body(1000, 500))], "draft", **prices)
    assert done is not None
    assert (done.model, done.cost_micro_usd) == ("small", 20)


def test_cost_is_unknown_without_a_price_and_tokens_default_to_zero() -> None:
    done = reply([httpx.Response(200, json=ok_body())])
    assert done == chat.Completion("hello", "test-model", 0, 0, None)


def test_an_unusable_answer_is_still_billed() -> None:
    done = reply(
        [httpx.Response(200, json={"usage": {"prompt_tokens": 7, "completion_tokens": 3}})], **PRICES
    )
    assert done is not None
    assert (done.text, done.input_tokens, done.output_tokens) == (None, 7, 3)


def test_empty_price_settings_mean_unknown() -> None:
    settings = make_settings(llm_input_price="", llm_output_price="")
    assert settings.llm_input_price is None


def test_breaker_stops_calling_a_failing_provider() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(401)

    model = ChatModel(make_settings(), client=httpx.AsyncClient(transport=httpx.MockTransport(handler)))

    async def go() -> list[str | None]:
        return [await model.complete(MESSAGES) for _ in range(6)]

    assert asyncio.run(go()) == [None] * 6
    assert len(seen) == 5

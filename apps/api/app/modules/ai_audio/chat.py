"""OpenAI-compatible chat client shared by Groq, Google Gemini and Ollama (ADR 0003).

URL, model and key come only from settings. Callers get None when the provider fails, so they can
fall back (catalog content, "AI is unavailable") without ever granting access.
"""

import asyncio
import logging
import random
from typing import Literal, NamedTuple, TypedDict

import httpx

from app.core.breaker import CircuitBreaker
from app.core.config import Settings

logger = logging.getLogger("cardfeed.ai")

TIMEOUT_SECONDS = 12.0
MAX_RETRIES = 2
RETRY_STATUS = {429, 500, 502, 503, 504}


# "draft" is a cheaper model for bulk work where a check follows (curriculum drafts); "moderation" is the
# safety classifier of the moderation module (ADR 0013), called only when MODERATION_MODEL is set.
Tier = Literal["main", "draft", "moderation"]


class ChatMessage(TypedDict):
    role: Literal["system", "user", "assistant"]
    content: str


class Completion(NamedTuple):
    text: str | None
    model: str
    input_tokens: int
    output_tokens: int
    cost_micro_usd: int | None  # None when the deployment has no price for the model


class ChatModel:
    def __init__(self, settings: Settings, client: httpx.AsyncClient | None = None) -> None:
        self._url = settings.llm_api_url.rstrip("/") + "/chat/completions"
        self._models = {
            "main": settings.llm_model,
            "draft": settings.llm_draft_model or settings.llm_model,
            "moderation": settings.moderation_model or "",
        }
        main = (settings.llm_input_price, settings.llm_output_price)
        draft = (settings.llm_draft_input_price, settings.llm_draft_output_price)
        self._prices = {
            "main": main,
            "draft": draft if settings.llm_draft_model else main,
            "moderation": (None, None),
        }
        # Gemini 3 always thinks and the thinking counts against max_tokens: on the tutor prompt "low" still
        # spends ~380 of its 400 tokens thinking, "minimal" almost none. Groq takes it only on some models and
        # Ollama not at all.
        google = settings.ai_provider == "google"
        self._extra: dict[str, str] = {"reasoning_effort": "minimal"} if google else {}
        self._breaker = CircuitBreaker()
        headers = {}
        if settings.llm_api_key is not None:
            headers["Authorization"] = f"Bearer {settings.llm_api_key.get_secret_value()}"
        self._client = client or httpx.AsyncClient(timeout=TIMEOUT_SECONDS)
        self._headers = headers

    async def complete(
        self, messages: list[ChatMessage], max_tokens: int = 512, tier: Tier = "main"
    ) -> str | None:
        done = await self.reply(messages, max_tokens, tier)
        return done.text if done is not None else None

    async def reply(
        self, messages: list[ChatMessage], max_tokens: int = 512, tier: Tier = "main"
    ) -> Completion | None:
        """None when the provider never answered; a Completion (maybe without text) when it did, since
        an answer is billed even when its body is unusable. While the breaker is open it fails at once."""
        if not self._breaker.allow():
            logger.warning("ai chat skipped: circuit open")
            return None
        done = await self._call(messages, max_tokens, tier)
        self._breaker.record(done is not None)
        return done

    async def _call(self, messages: list[ChatMessage], max_tokens: int, tier: Tier) -> Completion | None:
        payload = {"model": self._models[tier], "messages": messages, "max_tokens": max_tokens, **self._extra}
        for attempt in range(MAX_RETRIES + 1):
            try:
                resp = await self._client.post(self._url, json=payload, headers=self._headers)
            except httpx.TransportError as exc:
                logger.warning("ai chat transport error attempt=%d type=%s", attempt, type(exc).__name__)
            else:
                if resp.status_code == 200:
                    return self._completion(resp, tier)
                if resp.status_code not in RETRY_STATUS:
                    logger.warning("ai chat failed status=%d", resp.status_code)
                    return None
                logger.warning("ai chat retryable status=%d attempt=%d", resp.status_code, attempt)
            if attempt < MAX_RETRIES:
                await asyncio.sleep(0.5 * 2**attempt + random.uniform(0, 0.25))  # noqa: S311 (jitter, not crypto)
        return None

    def _completion(self, resp: httpx.Response, tier: Tier) -> Completion:
        input_tokens, output_tokens = _tokens(resp)
        input_price, output_price = self._prices[tier]
        cost = None
        if input_price is not None and output_price is not None:
            cost = int(
                input_tokens * input_price + output_tokens * output_price
            )  # USD per million = micro-USD each
        return Completion(_extract_text(resp), self._models[tier], input_tokens, output_tokens, cost)

    async def aclose(self) -> None:
        await self._client.aclose()


def _extract_text(resp: httpx.Response) -> str | None:
    try:
        choice = resp.json()["choices"][0]
        content = choice["message"]["content"]
    except ValueError, KeyError, IndexError, TypeError:
        logger.warning("ai chat returned an unexpected body")
        return None
    if choice.get("finish_reason") == "length":
        # Cut by max_tokens (thinking models spend it before answering): a fragment, never shown or saved.
        logger.warning("ai chat answer cut by the token limit")
        return None
    return content if isinstance(content, str) else None


def _tokens(resp: httpx.Response) -> tuple[int, int]:
    try:
        usage = resp.json()["usage"]
        prompt, completion = usage["prompt_tokens"], usage["completion_tokens"]
    except ValueError, KeyError, TypeError:
        return 0, 0
    if not isinstance(prompt, int) or not isinstance(completion, int):
        return 0, 0
    return max(prompt, 0), max(completion, 0)

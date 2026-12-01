"""OpenAI-compatible chat client shared by Groq, Google Gemini and Ollama (ADR 0003).

URL, model and key come only from settings. Callers get None when the provider fails, so they can
fall back (catalog content, "AI is unavailable") without ever granting access.
"""

import asyncio
import logging
import random
from typing import Literal, TypedDict

import httpx

from app.core.config import Settings

logger = logging.getLogger("cardfeed.ai")

TIMEOUT_SECONDS = 12.0
MAX_RETRIES = 2
RETRY_STATUS = {429, 500, 502, 503, 504}


# "draft" is a cheaper model for bulk work where a check follows (curriculum drafts).
Tier = Literal["main", "draft"]


class ChatMessage(TypedDict):
    role: Literal["system", "user", "assistant"]
    content: str


class ChatModel:
    def __init__(self, settings: Settings, client: httpx.AsyncClient | None = None) -> None:
        self._url = settings.llm_api_url.rstrip("/") + "/chat/completions"
        self._models = {"main": settings.llm_model, "draft": settings.llm_draft_model or settings.llm_model}
        headers = {}
        if settings.llm_api_key is not None:
            headers["Authorization"] = f"Bearer {settings.llm_api_key.get_secret_value()}"
        self._client = client or httpx.AsyncClient(timeout=TIMEOUT_SECONDS)
        self._headers = headers

    async def complete(
        self, messages: list[ChatMessage], max_tokens: int = 512, tier: Tier = "main"
    ) -> str | None:
        payload = {"model": self._models[tier], "messages": messages, "max_tokens": max_tokens}
        for attempt in range(MAX_RETRIES + 1):
            try:
                resp = await self._client.post(self._url, json=payload, headers=self._headers)
            except httpx.TransportError as exc:
                logger.warning("ai chat transport error attempt=%d type=%s", attempt, type(exc).__name__)
            else:
                if resp.status_code == 200:
                    return _extract_text(resp)
                if resp.status_code not in RETRY_STATUS:
                    logger.warning("ai chat failed status=%d", resp.status_code)
                    return None
                logger.warning("ai chat retryable status=%d attempt=%d", resp.status_code, attempt)
            if attempt < MAX_RETRIES:
                await asyncio.sleep(0.5 * 2**attempt + random.uniform(0, 0.25))  # noqa: S311 (jitter, not crypto)
        return None

    async def aclose(self) -> None:
        await self._client.aclose()


def _extract_text(resp: httpx.Response) -> str | None:
    try:
        content = resp.json()["choices"][0]["message"]["content"]
    except ValueError, KeyError, IndexError, TypeError:
        logger.warning("ai chat returned an unexpected body")
        return None
    return content if isinstance(content, str) else None

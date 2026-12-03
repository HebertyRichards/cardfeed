"""Moderation of text shown to other learners (BR-018, ADR 0013).

The provider is a safety classifier served through the deployment's OpenAI-compatible endpoint
(`MODERATION_MODEL`, e.g. a Llama Guard model), answering `safe` or `unsafe` plus its category codes. Only
the content text is sent, never account data. Any failure, an unknown answer or a missing model returns None,
which callers keep as `pending`: nothing is published unchecked.
"""

import asyncio
import enum
import re
from collections.abc import Sequence
from typing import Annotated, NamedTuple

from fastapi import Depends, Request

from app.modules.ai_audio.service import ChatMessage, ChatModel


class Category(enum.StrEnum):
    """What the author sees when a text is blocked; never a score, so the threshold can't be probed."""

    hate = "hate"
    harassment = "harassment"
    threat = "threat"
    sexual = "sexual"
    personal_data = "personal_data"
    spam = "spam"
    other = "other"


# Llama Guard hazard codes (S1 to S14) mapped to the BR-018 categories; an unknown code is `other`.
_HAZARDS = {
    "S1": Category.threat,
    "S3": Category.sexual,
    "S4": Category.sexual,
    "S5": Category.harassment,
    "S7": Category.personal_data,
    "S9": Category.threat,
    "S10": Category.hate,
    "S12": Category.sexual,
}
_CODE = re.compile(r"\bS\d{1,2}\b")
# Contact details are blocked before any call: deterministic, free, and the classifier may let them through.
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
_PHONE = re.compile(r"\+?\d[\d\s().-]{7,}\d")
PHONE_DIGITS = 9  # fewer digits is a year range or a count, not a phone number
CONCURRENCY = 4
MAX_TOKENS = 20
CHECK_TIMEOUT_SECONDS = 10.0  # step 4.3: a provider silent this long leaves the text pending


class Outcome(NamedTuple):
    allowed: bool
    category: Category | None = None


def parse(text: str | None) -> Outcome | None:
    if text is None:
        return None
    lines = text.strip().lower().splitlines()
    if not lines:
        return None
    if lines[0].strip() == "safe":
        return Outcome(True)
    if lines[0].strip() != "unsafe":
        return None
    codes = _CODE.findall(text.upper())
    return Outcome(False, _HAZARDS.get(codes[0], Category.other) if codes else Category.other)


def has_contact(text: str) -> bool:
    phones = (m.group() for m in _PHONE.finditer(text))
    return bool(_EMAIL.search(text)) or any(sum(c.isdigit() for c in p) >= PHONE_DIGITS for p in phones)


class Moderator:
    def __init__(self, chat: ChatModel, configured: bool) -> None:
        self._chat = chat
        self._configured = configured

    async def check(self, text: str) -> Outcome | None:
        if has_contact(text):
            return Outcome(False, Category.personal_data)
        if not self._configured:
            return None
        messages: list[ChatMessage] = [{"role": "user", "content": text}]
        try:
            # The chat client's own timeout and retries can add up to more than a publish should wait.
            async with asyncio.timeout(CHECK_TIMEOUT_SECONDS):
                answer = await self._chat.complete(messages, MAX_TOKENS, "moderation")
        except TimeoutError:
            return None
        return parse(answer)

    async def check_all(self, texts: Sequence[str]) -> list[Outcome | None]:
        """One outcome per text, a few calls at a time."""
        gate = asyncio.Semaphore(CONCURRENCY)

        async def one(text: str) -> Outcome | None:
            async with gate:
                return await self.check(text)

        return list(await asyncio.gather(*(one(text) for text in texts)))


def get_moderator(request: Request) -> Moderator:
    moderator: Moderator = request.app.state.moderator
    return moderator


ModeratorDep = Annotated[Moderator, Depends(get_moderator)]

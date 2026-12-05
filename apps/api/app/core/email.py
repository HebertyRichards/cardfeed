import asyncio
import logging
import random
from collections.abc import Mapping
from typing import Annotated, Literal

import httpx
from fastapi import BackgroundTasks, Depends, Request

from app.core.config import Settings

logger = logging.getLogger("cardfeed.email")

RESEND_URL = "https://api.resend.com/emails"
TIMEOUT_SECONDS = 10.0
# httpx times each read and write on its own, so a provider that trickles bytes could hold a send (and the
# rows a job locked for it) far longer; this caps a whole send, retries included.
SEND_DEADLINE_SECONDS = 25.0
MAX_RETRIES = 2
RETRY_STATUS = {429, 500, 502, 503, 504}
# Refusals about this one message (bad address, invalid field); any other refusal (401, 403...) is about the
# account, so it fails every send the same way. Resend also answers 400 for a malformed API key, told apart by
# its message (`_refused`).
RECIPIENT_STATUS = {400, 422}

Delivery = Literal["sent", "refused", "failed"]


class Mailer:
    """Plain-text email through the Resend HTTP API. Sending never raises: callers run it after the
    response (background task), and a lost email is recovered by asking for a new link. Jobs read the
    returned flag to retry later."""

    def __init__(self, settings: Settings, http: httpx.AsyncClient) -> None:
        self._settings = settings
        self._http = http

    async def send(self, to: str, subject: str, text: str) -> bool:
        return await self.deliver(to, subject, text) == "sent"

    async def deliver(self, to: str, subject: str, text: str) -> Delivery:
        """Like `send`, telling a refusal of this message ("refused") from a provider that is not working
        ("failed"), so a job stops only for the second."""
        key, sender = self._settings.resend_api_key, self._settings.email_from
        if key is None or not key.get_secret_value() or not sender:
            if self._settings.environment == "dev":
                logger.info("email not sent (no provider) subject=%r\n%s", subject, text)
            else:
                logger.warning("email provider not configured; email not sent subject=%r", subject)
            return "failed"
        payload = {"from": sender, "to": [to], "subject": subject, "text": text}
        headers = {"Authorization": f"Bearer {key.get_secret_value()}"}
        try:
            async with asyncio.timeout(SEND_DEADLINE_SECONDS):
                return await self._post(payload, headers, subject)
        except TimeoutError:
            logger.error("email not sent: no answer within %ss subject=%r", SEND_DEADLINE_SECONDS, subject)
            return "failed"

    async def _post(self, payload: Mapping[str, object], headers: dict[str, str], subject: str) -> Delivery:
        for attempt in range(MAX_RETRIES + 1):
            try:
                resp = await self._http.post(
                    RESEND_URL, json=payload, headers=headers, timeout=TIMEOUT_SECONDS
                )
            except httpx.TransportError as exc:
                logger.warning("email transport error attempt=%d type=%s", attempt, type(exc).__name__)
            else:
                if resp.is_success:
                    return "sent"
                name, message = _error(resp)
                # Only the error name: the message can quote the recipient's address.
                logger.warning("email refused status=%d name=%s", resp.status_code, name)
                if _refused(resp.status_code, name, message):
                    return "refused"
                if resp.status_code not in RETRY_STATUS:
                    return "failed"
            if attempt < MAX_RETRIES:
                await asyncio.sleep(0.5 * 2**attempt + random.uniform(0, 0.25))  # noqa: S311 (jitter, not crypto)
        logger.error("email not sent after retries subject=%r", subject)
        return "failed"


def _error(resp: httpx.Response) -> tuple[str, str]:
    """The provider's error name and message, or "unknown" and "" when the body has none."""
    try:
        body = resp.json()
        name, message = body.get("name"), body.get("message")
    except ValueError, AttributeError:
        return "unknown", ""
    return (name if isinstance(name, str) else "unknown"), (message if isinstance(message, str) else "")


def _refused(status: int, name: str, message: str) -> bool:
    """A refusal of this one message, not a key or account problem that would fail every send."""
    if status == 422:
        return True
    return status in RECIPIENT_STATUS and name == "validation_error" and "api key" not in message.lower()


class Outbox:
    """Queues email to go out after the response, so the response time never depends on (or reveals)
    whether an email was sent."""

    def __init__(self, mailer: Mailer, tasks: BackgroundTasks) -> None:
        self._mailer = mailer
        self._tasks = tasks

    def send(self, to: str, subject: str, text: str) -> None:
        self._tasks.add_task(self._mailer.send, to, subject, text)


def get_outbox(request: Request, tasks: BackgroundTasks) -> Outbox:
    return Outbox(request.app.state.mailer, tasks)


OutboxDep = Annotated[Outbox, Depends(get_outbox)]

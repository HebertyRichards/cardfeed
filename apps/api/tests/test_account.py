import asyncio
import json
import re
import time
from typing import Any

import fakeredis
import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update

from app.core import email
from app.core.email import Mailer
from app.modules.auth.models import User
from tests.conftest import make_settings
from tests.test_auth import PASSWORD, auth, signup, sync_db

NEW_PASSWORD = "another long passphrase"


class FakeMailer:
    def __init__(self) -> None:
        self.sent: list[tuple[str, str, str]] = []

    async def send(self, to: str, subject: str, text: str) -> None:
        self.sent.append((to, subject, text))

    def token(self, path: str) -> str:
        for _, _, text in reversed(self.sent):
            if match := re.search(rf"https://app\.example/{path}\?token=([\w-]+)", text):
                return match.group(1)
        raise AssertionError(f"no {path} link sent")


@pytest.fixture
def mailer(api: TestClient) -> FakeMailer:
    fake = FakeMailer()
    api.app.state.mailer = fake  # type: ignore[attr-defined]
    return fake


def login(api: TestClient, email: str = "ana@example.com", password: str = PASSWORD) -> httpx.Response:
    return api.post("/auth/login", json={"email": email, "password": password})


def session(api: TestClient, **kwargs: str) -> dict[str, str]:
    resp = login(api, **kwargs)
    assert resp.status_code == 200, resp.text
    return auth(resp.json()["session_token"])


def me(api: TestClient, headers: dict[str, str]) -> httpx.Response:
    return api.get("/auth/me", headers=headers)


# ---------- forgot and reset password ----------


def test_forgot_password_answers_the_same_for_unknown_accounts(api: TestClient, mailer: FakeMailer) -> None:
    signup(api)
    mailer.sent.clear()
    known = api.post("/auth/password/forgot", json={"email": "Ana@Example.com"})
    unknown = api.post("/auth/password/forgot", json={"email": "nobody@example.com"})
    assert (known.status_code, unknown.status_code) == (202, 202)
    assert known.content == unknown.content
    assert [to for to, _, _ in mailer.sent] == ["ana@example.com"]


def test_reset_sets_the_password_signs_out_everywhere_and_is_single_use(
    api: TestClient, mailer: FakeMailer, redis_server: fakeredis.FakeServer
) -> None:
    first = auth(signup(api).json()["session_token"])
    second = session(api)
    api.post("/auth/password/forgot", json={"email": "ana@example.com"})
    token = mailer.token("reset-password")
    (key,) = fakeredis.FakeRedis(server=redis_server).keys("reset:*")
    assert token not in key.decode()
    assert 0 < fakeredis.FakeRedis(server=redis_server).ttl(key) <= 30 * 60

    resp = api.post("/auth/password/reset", json={"token": token, "password": NEW_PASSWORD})
    assert resp.status_code == 204
    assert me(api, first).status_code == 401
    assert me(api, second).status_code == 401
    assert login(api).status_code == 401
    fresh = session(api, password=NEW_PASSWORD)
    assert me(api, fresh).json()["email_verified"] is True
    again = api.post("/auth/password/reset", json={"token": token, "password": NEW_PASSWORD})
    assert again.json()["error"]["code"] == "INVALID_TOKEN"


def test_reset_refuses_a_short_password(api: TestClient, mailer: FakeMailer) -> None:
    signup(api)
    api.post("/auth/password/forgot", json={"email": "ana@example.com"})
    resp = api.post(
        "/auth/password/reset", json={"token": mailer.token("reset-password"), "password": "short"}
    )
    assert resp.status_code == 422


def test_forgot_password_is_limited_per_address(api: TestClient, mailer: FakeMailer) -> None:
    signup(api)
    codes = [
        api.post(
            "/auth/password/forgot", json={"email": email}, headers={"X-Client-IP": f"9.9.9.{i}"}
        ).status_code
        for i, email in enumerate(
            ["ana@example.com", "ANA@example.com", "ana+x@example.com", "ana@example.com"]
        )
    ]
    assert codes == [202, 202, 202, 429]


# ---------- change password ----------


def test_change_password_keeps_this_session_and_signs_out_the_others(
    api: TestClient, mailer: FakeMailer
) -> None:
    current = auth(signup(api).json()["session_token"])
    other = session(api)
    mailer.sent.clear()
    body = {"current_password": PASSWORD, "new_password": NEW_PASSWORD}
    assert api.post("/auth/password/change", json=body, headers=current).status_code == 204
    assert me(api, current).status_code == 200
    assert me(api, other).status_code == 401
    assert login(api).status_code == 401
    assert login(api, password=NEW_PASSWORD).status_code == 200
    assert [(to, subject) for to, subject, _ in mailer.sent] == [
        ("ana@example.com", "Your password was changed")
    ]


def test_change_password_needs_the_current_one(api: TestClient, mailer: FakeMailer) -> None:
    headers = auth(signup(api).json()["session_token"])
    body = {"current_password": "wrong password!", "new_password": NEW_PASSWORD}
    resp = api.post("/auth/password/change", json=body, headers=headers)
    assert (resp.status_code, resp.json()["error"]["code"]) == (403, "WRONG_PASSWORD")
    assert login(api).status_code == 200


def test_change_password_is_limited(api: TestClient, mailer: FakeMailer) -> None:
    headers = auth(signup(api).json()["session_token"])
    body = {"current_password": "wrong password!", "new_password": NEW_PASSWORD}
    codes = [api.post("/auth/password/change", json=body, headers=headers).status_code for _ in range(6)]
    assert codes == [403] * 5 + [429]


def test_google_only_account_has_no_password_to_change(
    api: TestClient, mailer: FakeMailer, db_url: str
) -> None:
    headers = auth(signup(api).json()["session_token"])
    engine = sync_db(db_url)
    with engine.begin() as conn:
        conn.execute(update(User).values(password_hash=None))
    engine.dispose()
    assert me(api, headers).json()["has_password"] is False
    body = {"current_password": PASSWORD, "new_password": NEW_PASSWORD}
    resp = api.post("/auth/password/change", json=body, headers=headers)
    assert resp.json()["error"]["code"] == "PASSWORD_NOT_SET"


# ---------- change email ----------


def change_email(
    api: TestClient, headers: dict[str, str], new: str, password: str = PASSWORD
) -> httpx.Response:
    return api.post(
        "/auth/email/change", json={"new_email": new, "current_password": password}, headers=headers
    )


def test_change_email_waits_for_the_link_sent_to_the_new_address(api: TestClient, mailer: FakeMailer) -> None:
    headers = auth(signup(api).json()["session_token"])
    mailer.sent.clear()
    assert change_email(api, headers, "ana.new@example.com").status_code == 202
    assert [to for to, _, _ in mailer.sent] == ["ana.new@example.com", "ana@example.com"]
    assert "token=" not in mailer.sent[1][2]  # the old address only gets a notice
    assert me(api, headers).json()["email"] == "ana@example.com"

    token = mailer.token("confirm-email-change")
    assert api.post("/auth/email/change/confirm", json={"token": token}).status_code == 204
    assert me(api, headers).status_code == 401
    fresh = session(api, email="ana.new@example.com")
    user = me(api, fresh).json()
    assert (user["email"], user["email_verified"]) == ("ana.new@example.com", True)
    assert login(api).status_code == 401
    assert api.post("/auth/email/change/confirm", json={"token": token}).status_code == 400


def test_change_email_needs_the_password(api: TestClient, mailer: FakeMailer) -> None:
    headers = auth(signup(api).json()["session_token"])
    resp = change_email(api, headers, "ana.new@example.com", password="wrong password!")
    assert resp.json()["error"]["code"] == "WRONG_PASSWORD"
    assert mailer.sent[-1][1] == "Confirm your email"  # only the sign-up email


def test_change_email_to_an_address_in_use(api: TestClient, mailer: FakeMailer) -> None:
    headers = auth(signup(api).json()["session_token"])
    signup(api, "bia@example.com", ip="2.2.2.2")
    assert change_email(api, headers, "Bia+x@example.com").json()["error"]["code"] == "EMAIL_IN_USE"

    assert change_email(api, headers, "carla@example.com").status_code == 202
    token = mailer.token("confirm-email-change")
    signup(api, "carla@example.com", ip="3.3.3.3")
    resp = api.post("/auth/email/change/confirm", json={"token": token})
    assert resp.json()["error"]["code"] == "EMAIL_IN_USE"
    assert me(api, headers).json()["email"] == "ana@example.com"


# ---------- mailer ----------


def run_mailer(responses: list[httpx.Response | Exception], **settings: object) -> list[httpx.Request]:
    seen: list[httpx.Request] = []
    queue = list(responses)

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        item = queue.pop(0)
        if isinstance(item, Exception):
            raise item
        return item

    async def go() -> None:
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            await Mailer(make_settings(**settings), http).send("ana@example.com", "Hi", "Body")

    asyncio.run(go())
    return seen


@pytest.fixture
def no_sleep(monkeypatch: pytest.MonkeyPatch) -> None:
    async def instant(_: float) -> None:
        return None

    monkeypatch.setattr(email.asyncio, "sleep", instant)


SENDER: dict[str, Any] = {"resend_api_key": "re_test", "email_from": "cardfeed <no-reply@app.example>"}


def test_mailer_sends_plain_text_through_resend(no_sleep: None) -> None:
    (request,) = run_mailer([httpx.Response(200, json={"id": "x"})], **SENDER)
    assert str(request.url) == email.RESEND_URL
    assert request.headers["authorization"] == "Bearer re_test"
    body = json.loads(request.content)
    assert body == {"from": SENDER["email_from"], "to": ["ana@example.com"], "subject": "Hi", "text": "Body"}


def test_mailer_retries_twice_and_never_raises(no_sleep: None) -> None:
    seen = run_mailer([httpx.ConnectError("down"), httpx.Response(503), httpx.Response(503)], **SENDER)
    assert len(seen) == 3
    assert len(run_mailer([httpx.Response(422, json={"name": "validation_error"})], **SENDER)) == 1


def deliver(response: httpx.Response) -> str:
    async def go() -> str:
        async with httpx.AsyncClient(transport=httpx.MockTransport(lambda _: response)) as http:
            return await Mailer(make_settings(**SENDER), http).deliver("ana@example.com", "Hi", "Body")

    return asyncio.run(go())


def test_mailer_tells_a_refused_message_from_a_broken_key(no_sleep: None) -> None:
    bad_field = {"name": "validation_error", "message": "Invalid `to` field."}
    assert deliver(httpx.Response(400, json=bad_field)) == "refused"
    assert deliver(httpx.Response(422, json={"name": "missing_required_field"})) == "refused"
    bad_key = {"name": "validation_error", "message": "API key is invalid"}
    assert deliver(httpx.Response(400, json=bad_key)) == "failed"
    assert deliver(httpx.Response(400, json={"name": "invalid_idempotency_key"})) == "failed"
    assert deliver(httpx.Response(401, json=bad_key)) == "failed"


def test_mailer_without_a_key_sends_nothing() -> None:
    assert run_mailer([]) == []
    # .env.example ships `RESEND_API_KEY=`, which loads as an empty secret, not None.
    assert run_mailer([], resend_api_key="", email_from=SENDER["email_from"]) == []


def test_mailer_gives_up_when_the_provider_never_answers(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(email, "SEND_DEADLINE_SECONDS", 0.05)

    async def hang(_: httpx.Request) -> httpx.Response:
        await asyncio.Event().wait()
        raise AssertionError("unreachable")

    async def go() -> tuple[bool, float]:
        async with httpx.AsyncClient(transport=httpx.MockTransport(hang)) as http:
            started = time.monotonic()
            sent = await Mailer(make_settings(**SENDER), http).send("ana@example.com", "Hi", "Body")
            return sent, time.monotonic() - started

    sent, took = asyncio.run(asyncio.wait_for(go(), 2))  # without the deadline the send would hang forever
    assert sent is False
    assert took < 1

import base64
import json
import logging
import re
import time
from typing import Any
from urllib.parse import parse_qs, urlparse

import fakeredis
import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, update

from app.modules.auth.models import Role, User
from app.modules.auth.service import AdminUser, canonical_email

PASSWORD = "correct horse battery"


def signup(
    api: TestClient, email: str = "ana@example.com", ip: str = "1.1.1.1", **extra: Any
) -> httpx.Response:
    body = {"email": email, "password": PASSWORD, "time_zone": "America/Sao_Paulo", **extra}
    return api.post("/auth/signup", json=body, headers={"X-Client-IP": ip})


def auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def sync_db(db_url: str) -> Any:
    return create_engine(db_url.replace("+aiosqlite", ""))


# ---------- sign-up and login ----------


def test_signup_returns_session_and_unverified_user(api: TestClient) -> None:
    resp = signup(api)
    assert resp.status_code == 201
    body = resp.json()
    assert body["user"]["email_verified"] is False
    me = api.get("/auth/me", headers=auth(body["session_token"]))
    assert me.json()["email"] == "ana@example.com"
    assert "password_hash" not in me.text and "argon2" not in me.text


@pytest.mark.parametrize(
    ("raw", "canonical"),
    [
        ("Ana.Silva+promo@Gmail.com", "anasilva@gmail.com"),
        ("ana.silva@googlemail.com", "anasilva@gmail.com"),
        ("Ana.Silva+x@example.com", "ana.silva@example.com"),
    ],
)
def test_canonical_email(raw: str, canonical: str) -> None:
    assert canonical_email(raw) == canonical


def test_same_canonical_email_cannot_sign_up_twice(api: TestClient) -> None:
    assert signup(api, "ana.silva+a@gmail.com").status_code == 201
    resp = signup(api, "anasilva@googlemail.com", ip="2.2.2.2")
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "EMAIL_IN_USE"


def test_unknown_time_zone_is_refused(api: TestClient) -> None:
    resp = signup(api, time_zone="Mars/Olympus")
    assert resp.json()["error"]["code"] == "INVALID_TIME_ZONE"


def test_signup_rejects_extra_fields(api: TestClient) -> None:
    resp = signup(api, role="admin")
    assert resp.status_code == 422


def test_login_failure_is_generic(api: TestClient) -> None:
    signup(api)
    wrong = api.post("/auth/login", json={"email": "ana@example.com", "password": "nope"})
    missing = api.post("/auth/login", json={"email": "who@example.com", "password": "nope"})
    assert wrong.status_code == missing.status_code == 401
    assert wrong.json()["error"]["message"] == missing.json()["error"]["message"]


def test_login_works_with_any_email_spelling(api: TestClient) -> None:
    signup(api, "ana.silva@gmail.com")
    resp = api.post("/auth/login", json={"email": "AnaSilva+x@gmail.com", "password": PASSWORD})
    assert resp.status_code == 200


# ---------- rate limits (BR-014) and fail closed ----------


def test_signup_limited_to_three_per_ip_per_hour(api: TestClient) -> None:
    for i in range(3):
        assert signup(api, f"u{i}@example.com").status_code == 201
    assert signup(api, "u3@example.com").status_code == 429
    assert signup(api, "u4@example.com", ip="9.9.9.9").status_code == 201


def test_login_limited_per_account(api: TestClient) -> None:
    signup(api)
    for i in range(10):
        api.post(
            "/auth/login",
            json={"email": "ana@example.com", "password": "x"},
            headers={"X-Client-IP": f"3.3.3.{i}"},
        )
    resp = api.post("/auth/login", json={"email": "ana@example.com", "password": PASSWORD})
    assert resp.status_code == 429


def test_login_fails_closed_when_redis_is_down(api: TestClient, redis_server: fakeredis.FakeServer) -> None:
    signup(api)
    redis_server.connected = False
    resp = api.post("/auth/login", json={"email": "ana@example.com", "password": PASSWORD})
    assert resp.status_code == 503


# ---------- sessions ----------


def test_logout_revokes_the_session(api: TestClient) -> None:
    token = signup(api).json()["session_token"]
    assert api.post("/auth/logout", headers=auth(token)).status_code == 204
    assert api.get("/auth/me", headers=auth(token)).status_code == 401


def test_session_lives_in_redis_with_ttl(api: TestClient, redis_server: fakeredis.FakeServer) -> None:
    token = signup(api).json()["session_token"]
    r = fakeredis.FakeRedis(server=redis_server)
    (key,) = r.keys("session:*")
    assert token not in key.decode()  # only the hash is stored
    assert 0 < r.ttl(key) <= 30 * 86400
    r.delete(key)  # what expiry does
    assert api.get("/auth/me", headers=auth(token)).status_code == 401


def test_session_check_fails_closed_when_redis_is_down(
    api: TestClient, redis_server: fakeredis.FakeServer
) -> None:
    token = signup(api).json()["session_token"]
    redis_server.connected = False
    assert api.get("/auth/me", headers=auth(token)).status_code == 503


def test_user_response_has_plan_and_no_internal_id(api: TestClient) -> None:
    user = signup(api).json()["user"]
    assert user["plan"] == "free"
    assert "id" not in user


@pytest.mark.parametrize("header", [None, "Bearer", "Basic abc", "Bearer not-a-session"])
def test_bad_authorization_header(api: TestClient, header: str | None) -> None:
    headers = {"Authorization": header} if header else {}
    assert api.get("/auth/me", headers=headers).status_code == 401


def test_admin_dependency(api: TestClient, db_url: str) -> None:
    @api.app.get("/admin-only", summary="t", description="t")  # type: ignore[attr-defined, untyped-decorator]
    async def admin_only(user: AdminUser) -> dict[str, str]:
        return {"ok": user.email}

    token = signup(api).json()["session_token"]
    assert api.get("/admin-only", headers=auth(token)).status_code == 403
    engine = sync_db(db_url)
    with engine.begin() as conn:
        conn.execute(update(User).values(role=Role.admin))
    engine.dispose()
    assert api.get("/admin-only", headers=auth(token)).status_code == 200


# ---------- email verification ----------


def test_email_verification_link_is_single_use(make_api: Any, caplog: pytest.LogCaptureFixture) -> None:
    api = make_api(environment="dev")
    with caplog.at_level(logging.INFO, logger="cardfeed.email"):
        token = signup(api).json()["session_token"]
    match = re.search(r"https://app\.example/verify-email\?token=([\w-]+)", caplog.text)
    assert match
    assert api.post("/auth/email/verify", json={"token": match.group(1)}).status_code == 204
    assert api.get("/auth/me", headers=auth(token)).json()["email_verified"] is True
    assert api.post("/auth/email/verify", json={"token": match.group(1)}).status_code == 400


def test_verification_link_not_logged_outside_dev(api: TestClient, caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.INFO, logger="cardfeed.email"):
        signup(api)
    assert "token=" not in caplog.text


# ---------- time zone (BR-009) ----------


def test_time_zone_changes_once_per_30_days(api: TestClient) -> None:
    token = signup(api).json()["session_token"]
    first = api.patch("/auth/me/time-zone", json={"time_zone": "Europe/Lisbon"}, headers=auth(token))
    assert first.json()["time_zone"] == "Europe/Lisbon"
    second = api.patch("/auth/me/time-zone", json={"time_zone": "Asia/Tokyo"}, headers=auth(token))
    assert second.status_code == 409
    assert second.json()["error"]["code"] == "TIME_ZONE_CHANGE_LOCKED"


# ---------- Google sign-in (ADR 0005) ----------

GOOGLE = {
    "google_client_id": "cid",
    "google_client_secret": "csecret",
    "google_redirect_uri": "https://app.example/api/auth/google/callback",
}


def id_token(**claims: object) -> str:
    def enc(d: dict[str, object]) -> str:
        return base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b"=").decode()

    return f"{enc({'alg': 'RS256'})}.{enc(claims)}.sig"


def google_api(make_api: Any, claims: dict[str, object] | None = None, status: int = 200) -> TestClient:
    api: TestClient = make_api(**GOOGLE)
    seen: dict[str, Any] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen.update(parse_qs(request.content.decode()))
        nonce = api.app.state.last_nonce  # type: ignore[attr-defined]
        base = {
            "iss": "https://accounts.google.com",
            "aud": "cid",
            "exp": int(time.time()) + 300,
            "nonce": nonce,
            "sub": "g-123",
            "email": "ana@gmail.com",
            "email_verified": True,
        }
        base.update(claims or {})
        return httpx.Response(status, json={"id_token": id_token(**base)})

    api.app.state.http = httpx.AsyncClient(transport=httpx.MockTransport(handler))  # type: ignore[attr-defined]
    api.app.state.token_request = seen  # type: ignore[attr-defined]
    return api


def start(api: TestClient) -> str:
    resp = api.post("/auth/google/start", json={"time_zone": "America/Sao_Paulo"})
    assert resp.status_code == 200
    query = parse_qs(urlparse(resp.json()["authorization_url"]).query)
    assert query["code_challenge_method"] == ["S256"]
    assert query["state"] == [resp.json()["state"]]
    api.app.state.last_nonce = query["nonce"][0]  # type: ignore[attr-defined]
    state: str = resp.json()["state"]
    return state


def test_google_disabled_without_config(api: TestClient) -> None:
    resp = api.post("/auth/google/start", json={"time_zone": "America/Sao_Paulo"})
    assert resp.json()["error"]["code"] == "GOOGLE_LOGIN_DISABLED"


def test_google_sign_in_creates_verified_user(make_api: Any) -> None:
    api = google_api(make_api)
    state = start(api)
    resp = api.post("/auth/google/callback", json={"code": "c1", "state": state})
    assert resp.status_code == 200
    assert resp.json()["user"]["email_verified"] is True
    assert api.app.state.token_request["code_verifier"]  # type: ignore[attr-defined]
    replay = api.post("/auth/google/callback", json={"code": "c1", "state": state})
    assert replay.json()["error"]["code"] == "INVALID_STATE"


@pytest.mark.parametrize(
    "claims",
    [
        {"aud": "other"},
        {"nonce": "wrong"},
        {"email_verified": False},
        {"iss": "https://evil.example"},
        {"exp": 1},
    ],
)
def test_google_rejects_bad_id_token(make_api: Any, claims: dict[str, object]) -> None:
    api = google_api(make_api, claims)
    resp = api.post("/auth/google/callback", json={"code": "c", "state": start(api)})
    assert resp.status_code == 502


def test_google_token_endpoint_error(make_api: Any) -> None:
    api = google_api(make_api, status=400)
    resp = api.post("/auth/google/callback", json={"code": "c", "state": start(api)})
    assert resp.json()["error"]["code"] == "GOOGLE_LOGIN_FAILED"


def test_google_never_links_by_email(make_api: Any) -> None:
    api = google_api(make_api)
    signup(api, "ana@gmail.com")
    resp = api.post("/auth/google/callback", json={"code": "c", "state": start(api)})
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "ACCOUNT_EXISTS"

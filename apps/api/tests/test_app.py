import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel, ValidationError

from app.core import health
from app.core.error_codes import ERRORS, ErrorCode
from app.main import create_app
from tests.conftest import make_settings


def test_live(client: TestClient) -> None:
    resp = client.get("/health/live")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}
    assert len(resp.headers["x-request-id"]) == 32


def test_ready_reports_each_check(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    async def ok(_: object) -> bool:
        return True

    async def boom(_: object) -> bool:
        raise ConnectionError("secret host detail")

    monkeypatch.setattr(health, "_check_db", ok)
    monkeypatch.setattr(health, "_check_redis", ok)
    assert client.get("/health/ready").status_code == 200

    monkeypatch.setattr(health, "_check_redis", boom)
    resp = client.get("/health/ready")
    assert resp.status_code == 503
    assert resp.json() == {"status": "unavailable", "checks": {"database": "ok", "redis": "fail"}}
    assert "secret" not in resp.text


def test_not_found_uses_error_envelope(client: TestClient) -> None:
    resp = client.get("/nope")
    body = resp.json()["error"]
    assert resp.status_code == 404
    assert body["code"] == "NOT_FOUND"
    assert body["type"] == "not_found"
    assert body["request_id"] == resp.headers["x-request-id"]


def test_every_error_code_has_a_spec() -> None:
    assert set(ERRORS) == set(ErrorCode)


class Payload(BaseModel):
    password: str
    age: int


def _app_with_extra_routes() -> FastAPI:
    app = create_app(make_settings())

    @app.post("/echo", summary="Echo", description="Test route.")
    async def echo(payload: Payload) -> dict[str, int]:
        return {"age": payload.age}

    @app.get("/crash", summary="Crash", description="Test route.")
    async def crash() -> None:
        raise RuntimeError("internal detail")

    return app


def test_validation_error_does_not_echo_input() -> None:
    with TestClient(_app_with_extra_routes()) as c:
        resp = c.post("/echo", json={"password": "hunter2", "age": "x"})
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "VALIDATION_ERROR"
    assert "hunter2" not in resp.text
    assert "body.age" in resp.text


def test_unhandled_error_is_generic() -> None:
    with TestClient(_app_with_extra_routes(), raise_server_exceptions=False) as c:
        resp = c.get("/crash")
    assert resp.status_code == 500
    assert resp.json()["error"]["code"] == "INTERNAL_ERROR"
    assert "internal detail" not in resp.text


def test_every_route_has_summary_and_description(client: TestClient) -> None:
    paths = client.get("/openapi.json").json()["paths"]
    operations = [(path, method, op) for path, ops in paths.items() for method, op in ops.items()]
    assert operations
    missing = [
        f"{m.upper()} {p}" for p, m, op in operations if not op.get("summary") or not op.get("description")
    ]
    assert missing == []


def test_openapi_has_version_and_description(client: TestClient) -> None:
    info = client.get("/openapi.json").json()["info"]
    assert info["version"]
    assert info["description"]


def test_docs_hidden_in_prod() -> None:
    with TestClient(create_app(make_settings(environment="prod"))) as c:
        assert c.get("/openapi.json").status_code == 404
        assert c.get("/docs").status_code == 404


def test_cors_off_by_default(client: TestClient) -> None:
    resp = client.get("/health/live", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in resp.headers


def test_cors_allows_only_listed_origin() -> None:
    app = create_app(make_settings(cors_origins="https://app.example"))
    with TestClient(app) as c:
        ok = c.get("/health/live", headers={"Origin": "https://app.example"})
        bad = c.get("/health/live", headers={"Origin": "https://evil.example"})
    assert ok.headers["access-control-allow-origin"] == "https://app.example"
    assert "access-control-allow-origin" not in bad.headers


@pytest.mark.parametrize("origins", ["*", "http://app.example", "https://a.example,*"])
def test_cors_rejects_wildcard_and_plain_http(origins: str) -> None:
    with pytest.raises(ValidationError):
        make_settings(cors_origins=origins)

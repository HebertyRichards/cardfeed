from collections.abc import Iterator
from pathlib import Path
from typing import Any

import fakeredis
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

import app.core.redis.session
import app.modules.ai_audio.models
import app.modules.auth.models
import app.modules.billing.models
import app.modules.curriculum.models
import app.modules.decks.models
import app.modules.exams.models
import app.modules.feed.models
import app.modules.srs.models
from app.core.config import Settings
from app.core.db import Base
from app.main import create_app


def make_settings(**overrides: object) -> Settings:
    values: dict[str, object] = {
        "environment": "test",
        "database_url": "postgresql+asyncpg://u:p@127.0.0.1:1/db",
        "redis_url": "redis://127.0.0.1:1/0",
        "web_base_url": "https://app.example",
        "ai_provider": "ollama",
        "llm_api_url": "http://127.0.0.1:11434/v1",
        "llm_model": "test-model",
    }
    values.update(overrides)
    return Settings(_env_file=None, **values)  # type: ignore[arg-type, call-arg]


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(create_app(make_settings()), raise_server_exceptions=False) as c:
        yield c


@pytest.fixture
def redis_server() -> fakeredis.FakeServer:
    return fakeredis.FakeServer()


@pytest.fixture
def db_url(tmp_path: Path) -> str:
    path = tmp_path / "test.db"
    engine = create_engine(f"sqlite:///{path}")
    Base.metadata.create_all(engine)
    engine.dispose()
    return f"sqlite+aiosqlite:///{path}"


@pytest.fixture
def make_api(
    db_url: str, redis_server: fakeredis.FakeServer, monkeypatch: pytest.MonkeyPatch
) -> Iterator[Any]:
    """Builds a TestClient backed by a real SQLite file and an in-memory Redis."""

    class FakeRedisFactory:
        @staticmethod
        def from_url(*_: object, **__: object) -> fakeredis.FakeAsyncRedis:
            return fakeredis.FakeAsyncRedis(server=redis_server)

    monkeypatch.setattr(app.core.redis.session, "Redis", FakeRedisFactory)
    opened: list[TestClient] = []

    def factory(**overrides: object) -> TestClient:
        c = TestClient(create_app(make_settings(database_url=db_url, **overrides)))
        c.__enter__()
        opened.append(c)
        return c

    yield factory
    for c in opened:
        c.__exit__(None, None, None)


@pytest.fixture
def api(make_api: Any) -> TestClient:
    c: TestClient = make_api()
    return c

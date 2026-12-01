import uuid
from datetime import timedelta
from typing import Any
from urllib.parse import parse_qs, urlparse

import pytest
from botocore.stub import ANY, Stubber
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update

from app.core.errors import AppError
from app.core.storage import Storage
from app.modules.ai_audio.models import AudioAsset
from app.modules.ai_audio.service import store_audio
from app.modules.auth.models import User
from app.modules.curriculum.models import Card, Level
from tests.conftest import make_settings
from tests.test_auth import auth, signup, sync_db
from tests.test_curriculum import add_published, run_db

BUCKET: dict[str, Any] = {
    "s3_bucket": "cardfeed-audio-x1",
    "s3_endpoint_url": "https://t3.storageapi.dev",
    "s3_access_key_id": "tid_test",
    "s3_secret_access_key": "tsec_test_secret",
}
MP3 = b"ID3fake-mp3-bytes"


@pytest.fixture
def api(make_api: Any) -> TestClient:
    client: TestClient = make_api(**BUCKET)
    return client


def storage_of(api: TestClient) -> Storage:
    storage: Storage = api.app.state.storage  # type: ignore[attr-defined]
    return storage


def store(api: TestClient, db_url: str, owner: uuid.UUID | None = None, data: bytes = MP3) -> uuid.UUID:
    storage = storage_of(api)
    with Stubber(storage._client) as stub:
        params = {
            "Bucket": "cardfeed-audio-x1",
            "Key": ANY,
            "Body": data,
            "ContentType": "audio/mpeg",
            "CacheControl": ANY,
        }
        stub.add_response("put_object", {}, params)
        asset_id: uuid.UUID = run_db(db_url, lambda db: store_audio(db, storage, data, "audio/mpeg", owner))
        stub.assert_no_pending_responses()
    return asset_id


def user_id(api: TestClient, headers: dict[str, str], db_url: str) -> uuid.UUID:
    email = api.get("/auth/me", headers=headers).json()["email"]
    engine = sync_db(db_url)
    with engine.connect() as conn:
        value = conn.execute(select(User.id).where(User.email == email)).scalar_one()
    engine.dispose()
    return uuid.UUID(str(value))


def test_presigned_url_is_virtual_hosted_and_short_lived(api: TestClient, db_url: str) -> None:
    asset = store(api, db_url)
    headers = auth(signup(api).json()["session_token"])
    resp = api.get(f"/audio/{asset}", headers=headers)
    assert resp.status_code == 200
    assert resp.headers["cache-control"] == "private, no-store"
    url = urlparse(resp.json()["url"])
    assert url.hostname == "cardfeed-audio-x1.t3.storageapi.dev"
    assert url.path == f"/catalog/{asset}.mp3"
    query = parse_qs(url.query)
    assert query["X-Amz-Expires"] == ["3600"]
    assert "tsec_test_secret" not in resp.text


def test_path_style_when_the_bucket_needs_it() -> None:
    storage = Storage(make_settings(**BUCKET, s3_addressing_style="path"))
    url = urlparse(storage.url("catalog/a.mp3", timedelta(minutes=5)))
    assert (url.hostname, url.path) == ("t3.storageapi.dev", "/cardfeed-audio-x1/catalog/a.mp3")


def test_dynamic_audio_only_for_its_owner(api: TestClient, db_url: str) -> None:
    ana = auth(signup(api).json()["session_token"])
    bia = auth(signup(api, "bia@example.com", ip="2.2.2.2").json()["session_token"])
    asset = store(api, db_url, owner=user_id(api, ana, db_url))
    url = api.get(f"/audio/{asset}", headers=ana).json()["url"]
    assert urlparse(url).path.startswith("/users/")
    assert api.get(f"/audio/{asset}", headers=bia).status_code == 404
    assert api.get(f"/audio/{uuid.uuid4()}", headers=ana).status_code == 404
    assert api.get(f"/audio/{asset}").status_code == 401


def test_failed_upload_records_nothing(api: TestClient, db_url: str) -> None:
    storage = storage_of(api)
    with Stubber(storage._client) as stub:
        stub.add_client_error("put_object", "InternalError", http_status_code=500)
        with pytest.raises(AppError) as err:
            run_db(db_url, lambda db: store_audio(db, storage, MP3, "audio/mpeg", None))
    assert err.value.code == "STORAGE_UNAVAILABLE"
    assert run_db(db_url, lambda db: db.scalar(select(func.count()).select_from(AudioAsset))) == 0


@pytest.mark.parametrize(("data", "content_type"), [(MP3, "text/html"), (b"", "audio/mpeg")])
def test_only_audio_is_stored(api: TestClient, db_url: str, data: bytes, content_type: str) -> None:
    storage = storage_of(api)
    with pytest.raises(AppError):
        run_db(db_url, lambda db: store_audio(db, storage, data, content_type, None))


def test_without_a_bucket_audio_is_unavailable(make_api: Any, db_url: str) -> None:
    api = make_api()
    assert storage_of(api).enabled is False
    with pytest.raises(AppError) as err:
        run_db(db_url, lambda db: store_audio(db, storage_of(api), MP3, "audio/mpeg", None))
    assert err.value.code == "STORAGE_UNAVAILABLE"


def test_study_cards_carry_their_audio_ids(api: TestClient, db_url: str) -> None:
    add_published(db_url, Level.A1, 2)
    asset = store(api, db_url)
    engine = sync_db(db_url)
    with engine.begin() as conn:
        conn.execute(update(Card).where(Card.front == "A1-1").values(audio_asset_id=asset))
    engine.dispose()
    headers = auth(signup(api).json()["session_token"])
    first, second = api.get("/srs/en-US/today", headers=headers).json()["new"]
    assert first["audio_asset_id"] == str(asset)
    assert second["audio_asset_id"] is None

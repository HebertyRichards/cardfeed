import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

import app.modules.exams.service
import app.modules.srs.service
from app.modules.curriculum.models import Level
from app.modules.exams.models import Attempt
from tests.test_curriculum import run_db
from tests.test_srs import TODAY, answer, login, seed

STATUS = "/exams/en-US/status"
START = "/exams/en-US/attempts"


class Clock:
    def __init__(self, monkeypatch: pytest.MonkeyPatch) -> None:
        self.now = datetime(2026, 12, 1, 15, 0, tzinfo=UTC)
        for module in (app.modules.srs.service, app.modules.exams.service):
            monkeypatch.setattr(module, "utcnow", lambda: self.now)

    def advance(self, **delta: float) -> None:
        self.now += timedelta(**delta)


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch) -> Clock:
    return Clock(monkeypatch)


def finish_level(api: TestClient, headers: dict[str, str]) -> None:
    for card in api.get(TODAY, headers=headers).json()["new"]:
        assert answer(api, headers, card).status_code == 200


def answer_key(db_url: str, attempt_id: str) -> list[int]:
    async def load(db: Any) -> Any:
        return await db.scalar(select(Attempt.questions).where(Attempt.id == uuid.UUID(attempt_id)))

    return [q["answer"] for q in run_db(db_url, load)]


def submit(api: TestClient, headers: dict[str, str], attempt_id: str, options: list[int]) -> Any:
    body = {"answers": [{"question_id": i, "option": o} for i, o in enumerate(options)]}
    return api.post(f"/exams/attempts/{attempt_id}/submission", json=body, headers=headers)


def ready(api: TestClient, db_url: str) -> dict[str, str]:
    seed(db_url, Level.A1, 4)
    seed(db_url, Level.A2, 4)
    headers = login(api)
    finish_level(api, headers)
    return headers


def code(resp: Any) -> str:
    return str(resp.json()["error"]["code"])


def test_locked_until_every_card_of_the_level_was_reviewed(
    api: TestClient, db_url: str, clock: Clock
) -> None:
    seed(db_url, Level.A1, 4)
    headers = login(api)
    cards = api.get(TODAY, headers=headers).json()["new"]
    for card in cards[:3]:
        answer(api, headers, card)
    status = api.get(STATUS, headers=headers).json()
    assert (status["unlocked"], status["cards_total"], status["cards_reviewed"]) == (False, 4, 3)
    assert code(api.post(START, headers=headers)) == "EXAM_LOCKED"
    answer(api, headers, cards[3])
    assert api.get(STATUS, headers=headers).json()["unlocked"] is True


def test_attempt_never_carries_the_answer_key(api: TestClient, db_url: str, clock: Clock) -> None:
    headers = ready(api, db_url)
    resp = api.post(START, headers=headers)
    assert resp.status_code == 201
    attempt = resp.json()
    assert len(attempt["questions"]) == 4
    assert "answer" not in resp.text
    assert all(set(q) == {"question_id", "kind", "prompt", "options"} for q in attempt["questions"])
    again = api.post(START, headers=headers).json()
    assert again["exam_attempt_id"] == attempt["exam_attempt_id"]


@pytest.mark.parametrize(("right", "passed", "level"), [(4, True, "A2"), (3, True, "A2"), (2, False, "A1")])
def test_pass_at_75_percent_promotes(
    api: TestClient, db_url: str, clock: Clock, right: int, passed: bool, level: str
) -> None:
    headers = ready(api, db_url)
    attempt_id = api.post(START, headers=headers).json()["exam_attempt_id"]
    key = answer_key(db_url, attempt_id)
    options = [k if i < right else (k + 1) % 4 for i, k in enumerate(key)]
    result = submit(api, headers, attempt_id, options).json()
    assert (result["passed"], result["level"], result["score_percent"]) == (passed, level, right * 25.0)
    assert api.get(STATUS, headers=headers).json()["level"] == level


def test_fail_lists_cards_and_waits_12_hours(api: TestClient, db_url: str, clock: Clock) -> None:
    headers = ready(api, db_url)
    attempt_id = api.post(START, headers=headers).json()["exam_attempt_id"]
    key = answer_key(db_url, attempt_id)
    result = submit(api, headers, attempt_id, [(k + 1) % 4 for k in key]).json()
    assert result["passed"] is False
    assert len(result["cards_to_review"]) == 4
    assert result["retry_at"] == "2026-12-02T03:00:00Z"

    assert code(submit(api, headers, attempt_id, key)) == "EXAM_ALREADY_SUBMITTED"
    clock.advance(hours=11, minutes=59)
    assert code(api.post(START, headers=headers)) == "EXAM_COOLDOWN"
    clock.advance(minutes=1)
    assert api.post(START, headers=headers).json()["exam_attempt_id"] != attempt_id


def test_expired_attempt_counts_as_a_fail(api: TestClient, db_url: str, clock: Clock) -> None:
    headers = ready(api, db_url)
    attempt_id = api.post(START, headers=headers).json()["exam_attempt_id"]
    clock.advance(minutes=30)
    assert code(submit(api, headers, attempt_id, answer_key(db_url, attempt_id))) == "EXAM_EXPIRED"
    assert code(api.post(START, headers=headers)) == "EXAM_COOLDOWN"
    assert api.get(STATUS, headers=headers).json()["retry_at"] == "2026-12-02T03:30:00Z"


def test_other_users_attempt_is_not_found(api: TestClient, db_url: str, clock: Clock) -> None:
    headers = ready(api, db_url)
    attempt_id = api.post(START, headers=headers).json()["exam_attempt_id"]
    bia = login(api, "bia@example.com")
    assert submit(api, bia, attempt_id, [0, 0, 0, 0]).status_code == 404


def test_submission_accepts_only_answers(api: TestClient, db_url: str, clock: Clock) -> None:
    headers = ready(api, db_url)
    attempt_id = api.post(START, headers=headers).json()["exam_attempt_id"]
    url = f"/exams/attempts/{attempt_id}/submission"
    forged = {"answers": [], "score_percent": 100}
    assert api.post(url, json=forged, headers=headers).status_code == 422
    twice = {"answers": [{"question_id": 0, "option": 0}, {"question_id": 0, "option": 1}]}
    assert api.post(url, json=twice, headers=headers).status_code == 422

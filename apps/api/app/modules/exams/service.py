import re
import secrets
import uuid
from datetime import datetime, timedelta
from typing import Any

from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import utcnow
from app.core.error_codes import ErrorCode
from app.core.errors import AppError
from app.modules.curriculum import service as curriculum
from app.modules.curriculum.schemas import CardOut
from app.modules.exams.models import Attempt, Submission
from app.modules.exams.schemas import (
    AttemptOut,
    QuestionOut,
    ResultOut,
    ReviewCardOut,
    StatusOut,
    SubmitIn,
)
from app.modules.srs import service as srs

EXAM_SIZE = 20
PASS_PERCENT = 75.0
COOLDOWN = timedelta(hours=12)
ATTEMPT_TTL = timedelta(minutes=30)
DISTRACTORS = 3
LEVELS = [level.value for level in curriculum.Level]

_rng = secrets.SystemRandom()


def _next_level(level: str) -> str | None:
    index = LEVELS.index(level)
    return LEVELS[index + 1] if index + 1 < len(LEVELS) else None


async def _latest_attempt(
    db: AsyncSession, user_id: uuid.UUID, language: str, level: str
) -> tuple[Attempt | None, Submission | None]:
    attempt = await db.scalar(
        select(Attempt)
        .where(Attempt.user_id == user_id, Attempt.language == language, Attempt.level == level)
        .order_by(Attempt.created_at.desc())
        .limit(1)
    )
    if attempt is None:
        return None, None
    submission = await db.scalar(select(Submission).where(Submission.exam_attempt_id == attempt.id))
    return attempt, submission


# An attempt left to expire counts as a fail; otherwise opening and abandoning attempts would reveal the
# questions without ever waiting (BR-006).
def _retry_at(attempt: Attempt | None, submission: Submission | None, now: datetime) -> datetime | None:
    if attempt is None or (submission is None and attempt.expires_at > now):
        return None
    if submission is None:
        retry_at = attempt.expires_at + COOLDOWN
    elif submission.passed:
        return None
    else:
        retry_at = submission.created_at + COOLDOWN
    return retry_at if retry_at > now else None


async def status(db: AsyncSession, redis: Redis, user_id: uuid.UUID, language: str) -> StatusOut:
    await curriculum.require_target(db, language)
    now = utcnow()
    level = await srs.current_level(db, user_id, language)
    total, reviewed = await srs.level_progress(db, redis, user_id, language, level)
    next_level = _next_level(level)
    attempt, submission = await _latest_attempt(db, user_id, language, level)
    is_open = attempt is not None and submission is None and attempt.expires_at > now
    return StatusOut(
        level=level,
        next_level=next_level,
        unlocked=next_level is not None and total > 0 and reviewed >= total,
        cards_total=total,
        cards_reviewed=reviewed,
        retry_at=_retry_at(attempt, submission, now),
        open_attempt_id=attempt.id if is_open and attempt else None,
    )


def _blank(front: str, example: str) -> str | None:
    pattern = re.compile(rf"\b{re.escape(front)}\b", re.IGNORECASE)
    return pattern.sub("____", example) if pattern.search(example) else None


def _question(card: CardOut, others: list[CardOut]) -> dict[str, Any]:
    cloze = _blank(card.front, card.example)
    kind = _rng.choice(["meaning", "reverse"] + (["cloze"] if cloze else []))
    if kind == "meaning":
        prompt, answer, pool = card.front, card.back, {c.back for c in others}
    else:
        prompt = cloze if kind == "cloze" and cloze else card.back
        answer, pool = card.front, {c.front for c in others}
    pool.discard(answer)
    options = [*_rng.sample(sorted(pool), min(DISTRACTORS, len(pool))), answer]
    _rng.shuffle(options)
    return {
        "card_id": str(card.id),
        "kind": kind,
        "prompt": prompt,
        "options": options,
        "answer": options.index(answer),
    }


def _attempt_out(attempt: Attempt) -> AttemptOut:
    return AttemptOut(
        exam_attempt_id=attempt.id,
        level=attempt.level,
        expires_at=attempt.expires_at,
        questions=[
            QuestionOut(question_id=i, kind=q["kind"], prompt=q["prompt"], options=q["options"])
            for i, q in enumerate(attempt.questions)
        ],
    )


async def start(db: AsyncSession, redis: Redis, user_id: uuid.UUID, language: str) -> AttemptOut:
    state = await status(db, redis, user_id, language)
    if not state.unlocked:
        raise AppError(ErrorCode.EXAM_LOCKED)
    if state.open_attempt_id is not None:
        attempt = await db.get(Attempt, state.open_attempt_id)
        if attempt is not None:
            return _attempt_out(attempt)
    if state.retry_at is not None:
        raise AppError(ErrorCode.EXAM_COOLDOWN)
    cards = await curriculum.level_cards(db, redis, language, curriculum.Level(state.level))
    drawn = _rng.sample(cards, min(EXAM_SIZE, len(cards)))
    now = utcnow()
    attempt = Attempt(
        user_id=user_id,
        language=language,
        level=state.level,
        questions=[_question(card, cards) for card in drawn],
        created_at=now,
        expires_at=now + ATTEMPT_TTL,
    )
    db.add(attempt)
    await db.commit()
    return _attempt_out(attempt)


async def submit(db: AsyncSession, user_id: uuid.UUID, attempt_id: uuid.UUID, body: SubmitIn) -> ResultOut:
    now = utcnow()
    attempt = await db.scalar(select(Attempt).where(Attempt.id == attempt_id, Attempt.user_id == user_id))
    if attempt is None:
        raise AppError(ErrorCode.NOT_FOUND)
    latest, submission = await _latest_attempt(db, user_id, attempt.language, attempt.level)
    if latest is None or latest.id != attempt.id:
        # Two attempts opened at once: only the newest counts, so the other can't be a free second try.
        raise AppError(ErrorCode.EXAM_EXPIRED)
    if submission is not None:
        raise AppError(ErrorCode.EXAM_ALREADY_SUBMITTED)
    if attempt.expires_at <= now:
        raise AppError(ErrorCode.EXAM_EXPIRED)

    given = {a.question_id: a.option for a in body.answers}
    wrong = [q for i, q in enumerate(attempt.questions) if given.get(i) != q["answer"]]
    total = len(attempt.questions)
    score = round(100 * (total - len(wrong)) / total, 2) if total else 0.0
    passed = score >= PASS_PERCENT
    language = attempt.language
    next_level = _next_level(attempt.level)

    db.add(
        Submission(
            exam_attempt_id=attempt.id,
            answers={str(k): v for k, v in given.items()},
            score_percent=score,
            passed=passed,
            created_at=now,
        )
    )
    try:
        if passed and next_level is not None:
            await srs.promote(db, user_id, language, attempt.level, next_level)
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise AppError(ErrorCode.EXAM_ALREADY_SUBMITTED) from exc
    except AppError:
        await db.rollback()
        raise

    review: list[ReviewCardOut] = []
    if not passed:
        cards = await curriculum.cards_by_ids(db, [uuid.UUID(q["card_id"]) for q in wrong])
        review = [ReviewCardOut(card_id=c.id, front=c.front) for c in cards]
    return ResultOut(
        score_percent=score,
        passed=passed,
        level=next_level if passed and next_level else attempt.level,
        cards_to_review=review,
        retry_at=None if passed else now + COOLDOWN,
    )


async def has_open_attempt(db: AsyncSession, user_id: uuid.UUID, now: datetime) -> bool:
    """An unsubmitted attempt before its deadline, in any language; it blocks a pause (BR-010)."""
    submitted = select(Submission.id).where(Submission.exam_attempt_id == Attempt.id).exists()
    found = await db.scalar(
        select(Attempt.id).where(Attempt.user_id == user_id, Attempt.expires_at > now, ~submitted).limit(1)
    )
    return found is not None

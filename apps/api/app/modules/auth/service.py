"""Public API of the auth module (ADR 0002). Other modules import only from this file."""

import base64
import hashlib
import json
import logging
import secrets
import uuid
from datetime import datetime, timedelta
from functools import cache
from typing import Annotated, Any
from urllib.parse import urlencode
from zoneinfo import ZoneInfo, available_timezones

import httpx
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, Header, Request
from redis.asyncio import Redis
from redis.exceptions import RedisError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.db import get_session, utcnow
from app.core.errors import AppError
from app.modules.auth.models import Role, User

logger = logging.getLogger("cardfeed.auth")

SESSION_TTL = timedelta(days=30)
VERIFY_TTL = timedelta(hours=24)
TIME_ZONE_LOCK = timedelta(days=30)  # BR-009
GOOGLE_STATE_TTL_SECONDS = 600
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"  # noqa: S105 (URL, not a secret)
GOOGLE_ISSUERS = {"https://accounts.google.com", "accounts.google.com"}

_hasher = PasswordHasher()  # Argon2id
_DUMMY_HASH = _hasher.hash("timing-equalizer")


# ---------- helpers ----------


def canonical_email(email: str) -> str:
    """BR-013: lowercase, drop +tag, drop dots for Gmail."""
    local, _, domain = email.strip().lower().rpartition("@")
    local = local.split("+", 1)[0]
    if domain in {"gmail.com", "googlemail.com"}:
        local, domain = local.replace(".", ""), "gmail.com"
    return f"{local}@{domain}"


@cache
def _time_zones() -> frozenset[str]:
    return frozenset(available_timezones())


def _check_time_zone(time_zone: str) -> None:
    if time_zone not in _time_zones():
        raise AppError(422, "INVALID_TIME_ZONE", "Unknown time zone")


def _hash_token(raw: str) -> str:
    """Redis keys hold only the hash, so a Redis dump has no usable token."""
    return hashlib.sha256(raw.encode()).hexdigest()


def get_redis(request: Request) -> Redis:
    redis: Redis = request.app.state.redis
    return redis


def _as_uuid(value: bytes | str) -> uuid.UUID:
    return uuid.UUID(value.decode() if isinstance(value, bytes) else value)


def _unavailable() -> AppError:
    return AppError(503, "TEMPORARILY_UNAVAILABLE", "Try again in a few minutes")


def client_ip(request: Request) -> str:
    """Only the BFF reaches the API (ADR 0004); it forwards the browser IP in X-Client-IP."""
    forwarded = request.headers.get("x-client-ip", "").strip()
    return forwarded or (request.client.host if request.client else "unknown")


# ---------- password accounts ----------


async def signup(db: AsyncSession, email: str, password: str, time_zone: str) -> User:
    _check_time_zone(time_zone)
    user = User(
        email=email.strip(),
        canonical_email=canonical_email(email),
        password_hash=_hasher.hash(password),
        time_zone=time_zone,
        free_reset_weekday=datetime.now(ZoneInfo(time_zone)).weekday(),  # BR-008
    )
    db.add(user)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise AppError(409, "EMAIL_IN_USE", "This email already has an account") from exc
    return user


async def authenticate(db: AsyncSession, email: str, password: str) -> User:
    user = await db.scalar(select(User).where(User.canonical_email == canonical_email(email)))
    stored = user.password_hash if user is not None and user.password_hash else None
    try:
        # Always run one Argon2 verify so a missing account takes as long as a wrong password.
        _hasher.verify(stored or _DUMMY_HASH, password)
        ok = stored is not None
    except VerificationError, InvalidHashError:
        ok = False
    if not ok or user is None or stored is None:
        raise AppError(401, "INVALID_CREDENTIALS", "Incorrect email or password")
    if _hasher.check_needs_rehash(stored):
        user.password_hash = _hasher.hash(password)
        await db.commit()
    return user


# ---------- sessions (ADR 0005) ----------
# A session is one Redis key, session:{sha256(token)} -> user id, expiring with the session. Redis down means
# nobody is signed in (fail closed).


async def create_session(redis: Redis, user: User) -> tuple[str, datetime]:
    raw = secrets.token_urlsafe(32)
    try:
        await redis.set(f"session:{_hash_token(raw)}", str(user.id), ex=SESSION_TTL)
    except RedisError as exc:
        raise _unavailable() from exc
    return raw, utcnow() + SESSION_TTL


async def revoke_session(redis: Redis, raw_token: str) -> None:
    try:
        await redis.delete(f"session:{_hash_token(raw_token)}")
    except RedisError as exc:
        raise _unavailable() from exc


def session_token(authorization: Annotated[str | None, Header()] = None) -> str:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise AppError(401, "UNAUTHORIZED", "Sign in to continue")
    return token


async def current_user(
    token: Annotated[str, Depends(session_token)],
    redis: Annotated[Redis, Depends(get_redis)],
    db: Annotated[AsyncSession, Depends(get_session)],
) -> User:
    try:
        user_id = await redis.get(f"session:{_hash_token(token)}")
    except RedisError as exc:
        raise _unavailable() from exc
    user = await db.get(User, _as_uuid(user_id)) if user_id else None
    if user is None:
        raise AppError(401, "UNAUTHORIZED", "Sign in to continue")
    return user


async def verified_user(user: Annotated[User, Depends(current_user)]) -> User:
    """BR-013: AI and plan features require a verified email."""
    if user.email_verified_at is None:
        raise AppError(403, "EMAIL_NOT_VERIFIED", "Verify your email to use this feature")
    return user


async def admin_user(user: Annotated[User, Depends(current_user)]) -> User:
    if user.role != Role.admin:
        raise AppError(403, "FORBIDDEN", "Forbidden")
    return user


CurrentUser = Annotated[User, Depends(current_user)]
VerifiedUser = Annotated[User, Depends(verified_user)]
AdminUser = Annotated[User, Depends(admin_user)]


# ---------- email verification ----------
# verify:{sha256(token)} -> user id, 24 h, read with GETDEL so the link works once.


async def send_email_verification(redis: Redis, settings: Settings, user: User) -> None:
    raw = secrets.token_urlsafe(32)
    try:
        await redis.set(f"verify:{_hash_token(raw)}", str(user.id), ex=VERIFY_TTL)
    except RedisError as exc:
        raise _unavailable() from exc
    link = f"{settings.web_base_url.rstrip('/')}/verify-email?{urlencode({'token': raw})}"
    # No email provider yet: in dev the link goes to the console so the owner can open it.
    if settings.environment == "dev":
        logger.info("email verification link: %s", link)
    else:
        logger.warning("email provider not configured; verification email not sent")


async def confirm_email(db: AsyncSession, redis: Redis, raw_token: str) -> None:
    try:
        user_id = await redis.getdel(f"verify:{_hash_token(raw_token)}")
    except RedisError as exc:
        raise _unavailable() from exc
    user = await db.get(User, _as_uuid(user_id)) if user_id else None
    if user is None:
        raise AppError(400, "INVALID_TOKEN", "This link is invalid or has expired")
    if user.email_verified_at is None:
        user.email_verified_at = utcnow()
        await db.commit()


# ---------- profile ----------


async def change_time_zone(db: AsyncSession, user: User, time_zone: str) -> User:
    _check_time_zone(time_zone)
    if time_zone == user.time_zone:
        return user
    now = utcnow()
    if user.time_zone_changed_at is not None and now < user.time_zone_changed_at + TIME_ZONE_LOCK:
        raise AppError(409, "TIME_ZONE_CHANGE_LOCKED", "The time zone can change once every 30 days")
    user.time_zone = time_zone
    user.time_zone_changed_at = now
    await db.commit()
    return user


# ---------- Google sign-in (ADR 0005) ----------


def _google_config(settings: Settings) -> tuple[str, str, str]:
    if not (settings.google_client_id and settings.google_client_secret and settings.google_redirect_uri):
        raise AppError(503, "GOOGLE_LOGIN_DISABLED", "Google sign-in is not available")
    return (
        settings.google_client_id,
        settings.google_client_secret.get_secret_value(),
        settings.google_redirect_uri,
    )


async def google_start(settings: Settings, redis: Redis, time_zone: str) -> tuple[str, str]:
    """Returns (authorization_url, state). The BFF keeps the state in a cookie and compares it on return."""
    client_id, _, redirect_uri = _google_config(settings)
    _check_time_zone(time_zone)
    state, verifier, nonce = secrets.token_urlsafe(32), secrets.token_urlsafe(48), secrets.token_urlsafe(16)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    data = json.dumps({"verifier": verifier, "nonce": nonce, "time_zone": time_zone})
    try:
        await redis.set(f"oauth:google:{state}", data, ex=GOOGLE_STATE_TTL_SECONDS)
    except RedisError as exc:
        raise _unavailable() from exc
    query = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "openid email",
        "state": state,
        "nonce": nonce,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(query)}", state


async def google_finish(
    db: AsyncSession, redis: Redis, settings: Settings, http: httpx.AsyncClient, code: str, state: str
) -> User:
    client_id, client_secret, redirect_uri = _google_config(settings)
    try:
        stored = await redis.getdel(f"oauth:google:{state}")  # single use
    except RedisError as exc:
        raise _unavailable() from exc
    if stored is None:
        raise AppError(400, "INVALID_STATE", "Sign-in expired, start again")
    saved = json.loads(stored)

    failed = AppError(502, "GOOGLE_LOGIN_FAILED", "Google sign-in failed, try again")
    try:
        # No retry: the authorization code is single use.
        resp = await http.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": client_id,
                "client_secret": client_secret,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
                "code_verifier": saved["verifier"],
            },
            timeout=10.0,
        )
    except httpx.HTTPError as exc:
        raise failed from exc
    if resp.status_code != 200:
        logger.warning("google token exchange failed status=%d", resp.status_code)
        raise failed
    claims = _id_token_claims(resp.json().get("id_token"))
    if (
        claims.get("iss") not in GOOGLE_ISSUERS
        or claims.get("aud") != client_id
        or not isinstance(claims.get("exp"), int)
        or claims["exp"] < utcnow().timestamp()
        or claims.get("nonce") != saved["nonce"]
        or claims.get("email_verified") is not True
        or not isinstance(claims.get("sub"), str)
        or not isinstance(claims.get("email"), str)
    ):
        raise failed

    user = await db.scalar(select(User).where(User.google_sub == claims["sub"]))
    if user is not None:
        return user
    email: str = claims["email"]
    if await db.scalar(select(User.id).where(User.canonical_email == canonical_email(email))):
        # Never link by email alone (ADR 0005).
        raise AppError(409, "ACCOUNT_EXISTS", "This email already has an account; sign in with your password")
    time_zone: str = saved["time_zone"]
    user = User(
        email=email,
        canonical_email=canonical_email(email),
        google_sub=claims["sub"],
        email_verified_at=utcnow(),  # BR-013: Google sign-in counts as verified
        time_zone=time_zone,
        free_reset_weekday=datetime.now(ZoneInfo(time_zone)).weekday(),
    )
    db.add(user)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise AppError(409, "ACCOUNT_EXISTS", "This email already has an account") from exc
    return user


def _id_token_claims(id_token: object) -> dict[str, Any]:
    """The id_token came straight from Google's token endpoint over TLS, so the signature check can be
    skipped (OpenID Connect Core 3.1.3.7); issuer, audience, expiry and nonce are still checked."""
    if not isinstance(id_token, str) or id_token.count(".") != 2:
        return {}
    payload = id_token.split(".")[1]
    try:
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    except ValueError:
        return {}
    return claims if isinstance(claims, dict) else {}

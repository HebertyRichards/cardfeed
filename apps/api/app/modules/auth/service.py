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
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.db import get_session, utcnow
from app.core.error_codes import ErrorCode
from app.core.errors import AppError
from app.core.redis import utils as kv
from app.core.redis.session import RedisDep
from app.modules.auth.models import Role
from app.modules.auth.models import User as User

logger = logging.getLogger("cardfeed.auth")

SESSION_TTL = timedelta(days=30)
VERIFY_TTL = timedelta(hours=24)
TIME_ZONE_LOCK = timedelta(days=30)
GOOGLE_STATE_TTL = timedelta(minutes=10)
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"  # noqa: S105 (URL, not a secret)
GOOGLE_ISSUERS = {"https://accounts.google.com", "accounts.google.com"}

_hasher = PasswordHasher()
_DUMMY_HASH = _hasher.hash("timing-equalizer")


def canonical_email(email: str) -> str:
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
        raise AppError(ErrorCode.INVALID_TIME_ZONE)


def client_ip(request: Request) -> str:
    """Trusted only while the API is private and reached through the BFF (ADR 0004)."""
    forwarded = request.headers.get("x-client-ip", "").strip()
    return forwarded or (request.client.host if request.client else "unknown")


async def signup(db: AsyncSession, email: str, password: str, time_zone: str) -> User:
    _check_time_zone(time_zone)
    user = User(
        email=email.strip(),
        canonical_email=canonical_email(email),
        password_hash=_hasher.hash(password),
        time_zone=time_zone,
        free_reset_weekday=datetime.now(ZoneInfo(time_zone)).weekday(),
    )
    db.add(user)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise AppError(ErrorCode.EMAIL_IN_USE) from exc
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
        raise AppError(ErrorCode.INVALID_CREDENTIALS)
    if _hasher.check_needs_rehash(stored):
        user.password_hash = _hasher.hash(password)
        await db.commit()
    return user


async def create_session(redis: Redis, user: User) -> tuple[str, datetime]:
    raw = secrets.token_urlsafe(32)
    await kv.put(redis, kv.token_key("session", raw), str(user.id), SESSION_TTL)
    return raw, utcnow() + SESSION_TTL


async def revoke_session(redis: Redis, raw_token: str) -> None:
    await kv.delete(redis, kv.token_key("session", raw_token))


def session_token(authorization: Annotated[str | None, Header()] = None) -> str:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise AppError(ErrorCode.UNAUTHORIZED)
    return token


async def current_user(
    token: Annotated[str, Depends(session_token)],
    redis: RedisDep,
    db: Annotated[AsyncSession, Depends(get_session)],
) -> User:
    user_id = await kv.get(redis, kv.token_key("session", token))
    user = await db.get(User, uuid.UUID(user_id)) if user_id else None
    if user is None:
        raise AppError(ErrorCode.UNAUTHORIZED)
    return user


async def verified_user(user: Annotated[User, Depends(current_user)]) -> User:
    if user.email_verified_at is None:
        raise AppError(ErrorCode.EMAIL_NOT_VERIFIED)
    return user


async def admin_user(user: Annotated[User, Depends(current_user)]) -> User:
    if user.role != Role.admin:
        raise AppError(ErrorCode.FORBIDDEN)
    return user


CurrentUser = Annotated[User, Depends(current_user)]
VerifiedUser = Annotated[User, Depends(verified_user)]
AdminUser = Annotated[User, Depends(admin_user)]


async def send_email_verification(redis: Redis, settings: Settings, user: User) -> None:
    raw = secrets.token_urlsafe(32)
    await kv.put(redis, kv.token_key("verify", raw), str(user.id), VERIFY_TTL)
    link = f"{settings.web_base_url.rstrip('/')}/verify-email?{urlencode({'token': raw})}"
    # No email provider yet.
    if settings.environment == "dev":
        logger.info("email verification link: %s", link)
    else:
        logger.warning("email provider not configured; verification email not sent")


async def confirm_email(db: AsyncSession, redis: Redis, raw_token: str) -> None:
    user_id = await kv.take(redis, kv.token_key("verify", raw_token))
    user = await db.get(User, uuid.UUID(user_id)) if user_id else None
    if user is None:
        raise AppError(ErrorCode.INVALID_TOKEN)
    if user.email_verified_at is None:
        user.email_verified_at = utcnow()
        await db.commit()


async def change_time_zone(db: AsyncSession, user: User, time_zone: str) -> User:
    _check_time_zone(time_zone)
    if time_zone == user.time_zone:
        return user
    now = utcnow()
    if user.time_zone_changed_at is not None and now < user.time_zone_changed_at + TIME_ZONE_LOCK:
        raise AppError(ErrorCode.TIME_ZONE_CHANGE_LOCKED)
    user.time_zone = time_zone
    user.time_zone_changed_at = now
    await db.commit()
    return user


def _google_config(settings: Settings) -> tuple[str, str, str]:
    if not (settings.google_client_id and settings.google_client_secret and settings.google_redirect_uri):
        raise AppError(ErrorCode.GOOGLE_LOGIN_DISABLED)
    return (
        settings.google_client_id,
        settings.google_client_secret.get_secret_value(),
        settings.google_redirect_uri,
    )


async def google_start(settings: Settings, redis: Redis, time_zone: str) -> tuple[str, str]:
    client_id, _, redirect_uri = _google_config(settings)
    _check_time_zone(time_zone)
    state, verifier, nonce = secrets.token_urlsafe(32), secrets.token_urlsafe(48), secrets.token_urlsafe(16)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    data = json.dumps({"verifier": verifier, "nonce": nonce, "time_zone": time_zone})
    await kv.put(redis, f"oauth:google:{state}", data, GOOGLE_STATE_TTL)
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
    stored = await kv.take(redis, f"oauth:google:{state}")
    if stored is None:
        raise AppError(ErrorCode.INVALID_STATE)
    saved = json.loads(stored)

    failed = AppError(ErrorCode.GOOGLE_LOGIN_FAILED)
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
        raise AppError(ErrorCode.ACCOUNT_EXISTS)
    time_zone: str = saved["time_zone"]
    user = User(
        email=email,
        canonical_email=canonical_email(email),
        google_sub=claims["sub"],
        email_verified_at=utcnow(),
        time_zone=time_zone,
        free_reset_weekday=datetime.now(ZoneInfo(time_zone)).weekday(),
    )
    db.add(user)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise AppError(ErrorCode.ACCOUNT_EXISTS) from exc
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

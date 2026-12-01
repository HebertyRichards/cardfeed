import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.ratelimit import enforce
from app.modules.auth import service
from app.modules.auth.models import Role, User
from app.modules.auth.service import CurrentUser

router = APIRouter(prefix="/auth", tags=["auth"])

Db = Annotated[AsyncSession, Depends(get_session)]
HOUR, DAY, QUARTER = 3600, 86400, 900


class In(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SignupIn(In):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    time_zone: str = Field(max_length=64)


class LoginIn(In):
    email: EmailStr
    password: str = Field(max_length=128)


class TokenIn(In):
    token: str = Field(max_length=128)


class TimeZoneIn(In):
    time_zone: str = Field(max_length=64)


class GoogleCallbackIn(In):
    code: str = Field(max_length=2048)
    state: str = Field(max_length=128)


class UserOut(BaseModel):
    id: uuid.UUID
    email: str
    email_verified: bool
    role: Role
    time_zone: str

    @classmethod
    def of(cls, user: User) -> UserOut:
        return cls(
            id=user.id,
            email=user.email,
            email_verified=user.email_verified_at is not None,
            role=user.role,
            time_zone=user.time_zone,
        )


class SessionOut(BaseModel):
    session_token: str
    expires_at: datetime
    user: UserOut


class GoogleStartOut(BaseModel):
    authorization_url: str
    state: str


async def _session_out(db: AsyncSession, user: User) -> SessionOut:
    token, expires_at = await service.create_session(db, user)
    return SessionOut(session_token=token, expires_at=expires_at, user=UserOut.of(user))


@router.post(
    "/signup",
    status_code=201,
    summary="Sign up with email and password",
    description="Creates the account, sends the verification email and returns a session token for the BFF "
    "to keep in an HttpOnly cookie. Limited to 3 sign-ups per IP per hour and 5 per day (BR-014). "
    "Disposable email domains are refused (BR-013).",
)
async def signup(body: SignupIn, request: Request, db: Db) -> SessionOut:
    ip = service.client_ip(request)
    await enforce(request.app.state.redis, [(f"signup:h:{ip}", 3, HOUR), (f"signup:d:{ip}", 5, DAY)])
    user = await service.signup(db, body.email, body.password, body.time_zone)
    await service.send_email_verification(db, request.app.state.settings, user)
    return await _session_out(db, user)


@router.post(
    "/login",
    summary="Sign in with email and password",
    description="Returns a session token. Any failure answers 401 INVALID_CREDENTIALS without saying whether "
    "the email exists. Limited per IP and per account.",
)
async def login(body: LoginIn, request: Request, db: Db) -> SessionOut:
    ip = service.client_ip(request)
    account = service.canonical_email(body.email)
    await enforce(
        request.app.state.redis, [(f"login:ip:{ip}", 30, QUARTER), (f"login:acct:{account}", 10, QUARTER)]
    )
    user = await service.authenticate(db, body.email, body.password)
    return await _session_out(db, user)


@router.post(
    "/logout",
    status_code=204,
    summary="Sign out",
    description="Deletes the current session on the server. The BFF clears its cookie.",
)
async def logout(token: Annotated[str, Depends(service.session_token)], db: Db) -> Response:
    await service.revoke_session(db, token)
    return Response(status_code=204)


@router.get("/me", summary="Current user", description="Profile of the signed-in user.")
async def me(user: CurrentUser) -> UserOut:
    return UserOut.of(user)


@router.patch(
    "/me/time-zone",
    summary="Change time zone",
    description="Accepts an IANA name from the server list. Allowed once every 30 days; earlier answers 409 "
    "TIME_ZONE_CHANGE_LOCKED (BR-009).",
)
async def change_time_zone(body: TimeZoneIn, user: CurrentUser, db: Db) -> UserOut:
    return UserOut.of(await service.change_time_zone(db, user, body.time_zone))


@router.post(
    "/email/verify",
    status_code=204,
    summary="Confirm email",
    description="Consumes the single-use token from the verification link (valid for 24 hours).",
)
async def verify_email(body: TokenIn, request: Request, db: Db) -> Response:
    await enforce(request.app.state.redis, [(f"verify:{service.client_ip(request)}", 20, HOUR)])
    await service.confirm_email(db, body.token)
    return Response(status_code=204)


@router.post(
    "/email/resend",
    status_code=202,
    summary="Resend verification email",
    description="Sends a new verification link to the signed-in user. Limited to 3 per hour.",
)
async def resend_verification(user: CurrentUser, request: Request, db: Db) -> Response:
    if user.email_verified_at is None:
        await enforce(request.app.state.redis, [(f"resend:{user.id}", 3, HOUR)])
        await service.send_email_verification(db, request.app.state.settings, user)
    return Response(status_code=202)


@router.post(
    "/google/start",
    summary="Start Google sign-in",
    description="Returns the Google authorization URL (PKCE) and the state. The BFF stores the state in a "
    "short-lived HttpOnly cookie and redirects the browser. 503 when Google sign-in is not configured.",
)
async def google_start(body: TimeZoneIn, request: Request) -> GoogleStartOut:
    await enforce(request.app.state.redis, [(f"google:{service.client_ip(request)}", 20, HOUR)])
    url, state = await service.google_start(
        request.app.state.settings, request.app.state.redis, body.time_zone
    )
    return GoogleStartOut(authorization_url=url, state=state)


@router.post(
    "/google/callback",
    summary="Finish Google sign-in",
    description="The BFF sends the code and state after checking the state against its cookie. The account "
    "is matched by Google `sub`; an existing password account with the same email answers 409 "
    "ACCOUNT_EXISTS.",
)
async def google_callback(body: GoogleCallbackIn, request: Request, db: Db) -> SessionOut:
    await enforce(request.app.state.redis, [(f"google:{service.client_ip(request)}", 20, HOUR)])
    state = request.app.state
    user = await service.google_finish(db, state.redis, state.settings, state.http, body.code, body.state)
    return await _session_out(db, user)

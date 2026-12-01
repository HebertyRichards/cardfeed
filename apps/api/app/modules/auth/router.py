from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.email import OutboxDep
from app.core.ratelimit import enforce
from app.core.redis.session import RedisDep
from app.modules.auth import service
from app.modules.auth.models import User
from app.modules.auth.schemas import (
    ChangeEmailIn,
    ChangePasswordIn,
    ForgotPasswordIn,
    GoogleCallbackIn,
    GoogleStartOut,
    LoginIn,
    ResetPasswordIn,
    SessionOut,
    SignupIn,
    TimeZoneIn,
    TokenIn,
    UserOut,
)
from app.modules.auth.service import CurrentUser
from app.modules.billing.service import entitlement

router = APIRouter(prefix="/auth", tags=["auth"])

Db = Annotated[AsyncSession, Depends(get_session)]
HOUR, DAY, QUARTER = 3600, 86400, 900


async def _user_out(db: AsyncSession, redis: Redis, user: User) -> UserOut:
    return UserOut(
        email=user.email,
        email_verified=user.email_verified,
        has_password=user.has_password,
        role=user.role,
        plan=(await entitlement(db, redis, user.id)).plan.value,
        time_zone=user.time_zone,
    )


async def _session_out(db: AsyncSession, redis: Redis, user: User) -> SessionOut:
    token, expires_at = await service.create_session(redis, user)
    return SessionOut(session_token=token, expires_at=expires_at, user=await _user_out(db, redis, user))


@router.post(
    "/signup",
    status_code=201,
    summary="Sign up with email and password",
    description="Creates the account, sends the verification email and returns a session token for the BFF "
    "to keep in an HttpOnly cookie. Limited to 3 sign-ups per IP per hour and 5 per day (BR-014). "
    "The email counts as unique after canonicalization (BR-013).",
)
async def signup(body: SignupIn, request: Request, db: Db, redis: RedisDep, outbox: OutboxDep) -> SessionOut:
    ip = service.client_ip(request)
    await enforce(redis, [(f"signup:h:{ip}", 3, HOUR), (f"signup:d:{ip}", 5, DAY)])
    user = await service.signup(db, body.email, body.password, body.time_zone)
    await service.send_email_verification(redis, request.app.state.settings, outbox, user)
    return await _session_out(db, redis, user)


@router.post(
    "/login",
    summary="Sign in with email and password",
    description="Returns a session token. Any failure answers 401 INVALID_CREDENTIALS without saying whether "
    "the email exists. Limited per IP and per account.",
)
async def login(body: LoginIn, request: Request, db: Db, redis: RedisDep) -> SessionOut:
    ip = service.client_ip(request)
    account = service.canonical_email(body.email)
    await enforce(redis, [(f"login:ip:{ip}", 30, QUARTER), (f"login:acct:{account}", 10, QUARTER)])
    user = await service.authenticate(db, body.email, body.password)
    return await _session_out(db, redis, user)


@router.post(
    "/logout",
    status_code=204,
    summary="Sign out",
    description="Deletes the current session on the server. The BFF clears its cookie.",
)
async def logout(token: Annotated[str, Depends(service.session_token)], redis: RedisDep) -> Response:
    await service.revoke_session(redis, token)
    return Response(status_code=204)


@router.get("/me", summary="Current user", description="Profile of the signed-in user.")
async def me(user: CurrentUser, db: Db, redis: RedisDep) -> UserOut:
    return await _user_out(db, redis, user)


@router.patch(
    "/me/time-zone",
    summary="Change time zone",
    description="Accepts an IANA name from the server list. Allowed once every 30 days; earlier answers 409 "
    "TIME_ZONE_CHANGE_LOCKED (BR-009).",
)
async def change_time_zone(body: TimeZoneIn, user: CurrentUser, db: Db, redis: RedisDep) -> UserOut:
    return await _user_out(db, redis, await service.change_time_zone(db, user, body.time_zone))


@router.post(
    "/email/verify",
    status_code=204,
    summary="Confirm email",
    description="Consumes the single-use token from the verification link (valid for 24 hours).",
)
async def verify_email(body: TokenIn, request: Request, db: Db, redis: RedisDep) -> Response:
    await enforce(redis, [(f"verify:{service.client_ip(request)}", 20, HOUR)])
    await service.confirm_email(db, redis, body.token)
    return Response(status_code=204)


@router.post(
    "/email/resend",
    status_code=202,
    summary="Resend verification email",
    description="Sends a new verification link to the signed-in user. Limited to 3 per hour.",
)
async def resend_verification(
    user: CurrentUser, request: Request, redis: RedisDep, outbox: OutboxDep
) -> Response:
    if user.email_verified_at is None:
        await enforce(redis, [(f"resend:{user.id}", 3, HOUR)])
        await service.send_email_verification(redis, request.app.state.settings, outbox, user)
    return Response(status_code=202)


@router.post(
    "/password/forgot",
    status_code=202,
    summary="Ask for a password reset link",
    description="Always answers 202, whether or not the account exists. When it does, a single-use link "
    "valid for 30 minutes goes to its email. Limited per IP and per address.",
)
async def forgot_password(
    body: ForgotPasswordIn, request: Request, db: Db, redis: RedisDep, outbox: OutboxDep
) -> Response:
    ip, account = service.client_ip(request), service.canonical_email(body.email)
    await enforce(redis, [(f"forgot:ip:{ip}", 5, HOUR), (f"forgot:acct:{account}", 3, HOUR)])
    await service.request_password_reset(db, redis, request.app.state.settings, outbox, body.email)
    return Response(status_code=202)


@router.post(
    "/password/reset",
    status_code=204,
    summary="Set a new password from the reset link",
    description="Consumes the reset token, sets the password, confirms the email and signs out every session "
    "of the account. 400 INVALID_TOKEN when the link is expired or used.",
)
async def reset_password(body: ResetPasswordIn, request: Request, db: Db, redis: RedisDep) -> Response:
    await enforce(redis, [(f"reset:{service.client_ip(request)}", 20, HOUR)])
    await service.reset_password(db, redis, body.token, body.password)
    return Response(status_code=204)


@router.post(
    "/password/change",
    status_code=204,
    summary="Change password",
    description="Needs the current password (403 WRONG_PASSWORD; 409 PASSWORD_NOT_SET for an account that "
    "only signs in with Google). Keeps this session, signs out every other one and emails a notice. "
    "Limited to 5 tries per 15 minutes.",
)
async def change_password(
    body: ChangePasswordIn,
    user: CurrentUser,
    token: Annotated[str, Depends(service.session_token)],
    db: Db,
    redis: RedisDep,
    outbox: OutboxDep,
) -> Response:
    await enforce(redis, [(f"pwchange:{user.id}", 5, QUARTER)])
    await service.change_password(db, redis, outbox, user, body.current_password, body.new_password, token)
    return Response(status_code=204)


@router.post(
    "/email/change",
    status_code=202,
    summary="Ask to change email",
    description="Needs the current password. Sends a confirmation link (1 hour, single use) to the new "
    "address and a notice to the current one; nothing changes until the link is used. 409 EMAIL_IN_USE "
    "when the new address already has an account. Limited to 3 per hour.",
)
async def change_email(
    body: ChangeEmailIn, user: CurrentUser, request: Request, db: Db, redis: RedisDep, outbox: OutboxDep
) -> Response:
    await enforce(redis, [(f"emailchange:{user.id}", 3, HOUR)])
    await service.request_email_change(
        db, redis, request.app.state.settings, outbox, user, body.new_email, body.current_password
    )
    return Response(status_code=202)


@router.post(
    "/email/change/confirm",
    status_code=204,
    summary="Confirm the new email",
    description="Consumes the token from the link sent to the new address, switches the account to it as "
    "verified and signs out every session. 400 INVALID_TOKEN, 409 EMAIL_IN_USE.",
)
async def confirm_email_change(body: TokenIn, request: Request, db: Db, redis: RedisDep) -> Response:
    await enforce(redis, [(f"verify:{service.client_ip(request)}", 20, HOUR)])
    await service.confirm_email_change(db, redis, body.token)
    return Response(status_code=204)


@router.post(
    "/google/start",
    summary="Start Google sign-in",
    description="Returns the Google authorization URL (PKCE) and the state. The BFF stores the state in a "
    "short-lived HttpOnly cookie and redirects the browser. 503 when Google sign-in is not configured.",
)
async def google_start(body: TimeZoneIn, request: Request, redis: RedisDep) -> GoogleStartOut:
    await enforce(redis, [(f"google:{service.client_ip(request)}", 20, HOUR)])
    url, state = await service.google_start(request.app.state.settings, redis, body.time_zone)
    return GoogleStartOut(authorization_url=url, state=state)


@router.post(
    "/google/callback",
    summary="Finish Google sign-in",
    description="The BFF sends the code and state after checking the state against its cookie. The account "
    "is matched by Google `sub`; an existing password account with the same email answers 409 "
    "ACCOUNT_EXISTS.",
)
async def google_callback(body: GoogleCallbackIn, request: Request, db: Db, redis: RedisDep) -> SessionOut:
    await enforce(redis, [(f"google:{service.client_ip(request)}", 20, HOUR)])
    state = request.app.state
    user = await service.google_finish(db, redis, state.settings, state.http, body.code, body.state)
    return await _session_out(db, redis, user)

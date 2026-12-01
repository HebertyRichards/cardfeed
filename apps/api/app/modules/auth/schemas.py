from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.modules.auth.models import Plan, Role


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
    """Only what the screens need; the internal user id is never sent."""

    model_config = ConfigDict(from_attributes=True)

    email: str
    email_verified: bool
    role: Role
    plan: Plan
    time_zone: str


class SessionOut(BaseModel):
    session_token: str
    expires_at: datetime
    user: UserOut


class GoogleStartOut(BaseModel):
    authorization_url: str
    state: str

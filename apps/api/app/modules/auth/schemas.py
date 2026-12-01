from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.modules.auth.models import Role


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


class ForgotPasswordIn(In):
    email: EmailStr


class ResetPasswordIn(In):
    token: str = Field(max_length=128)
    password: str = Field(min_length=10, max_length=128)


class ChangePasswordIn(In):
    current_password: str = Field(max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


class ChangeEmailIn(In):
    new_email: EmailStr
    current_password: str = Field(max_length=128)


class TimeZoneIn(In):
    time_zone: str = Field(max_length=64)


class GoogleCallbackIn(In):
    code: str = Field(max_length=2048)
    state: str = Field(max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    email: str
    email_verified: bool
    has_password: bool
    role: Role
    plan: Literal["free", "vip"]
    time_zone: str


class SessionOut(BaseModel):
    session_token: str
    expires_at: datetime
    user: UserOut


class GoogleStartOut(BaseModel):
    authorization_url: str
    state: str

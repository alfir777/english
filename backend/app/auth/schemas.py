from typing import Literal

from pydantic import ConfigDict

from app.core.schemas import CsrfBody


class LoginBody(CsrfBody):
    identifier: str
    password: str


class RegisterBody(CsrfBody):
    model_config = ConfigDict(extra="forbid")

    email: str
    name: str
    password: str
    role: Literal["adult", "parent", "teacher"]


class PasswordResetRequestBody(CsrfBody):
    email: str


class PasswordResetConfirmBody(CsrfBody):
    token: str
    password: str


class RecoveryCodeBody(CsrfBody):
    username: str
    code: str
    password: str

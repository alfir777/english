from app.core.schemas import CsrfBody


class LoginBody(CsrfBody):
    identifier: str
    password: str


class RegisterBody(CsrfBody):
    email: str
    name: str
    password: str
    role: str


class PasswordResetRequestBody(CsrfBody):
    email: str


class PasswordResetConfirmBody(CsrfBody):
    token: str
    password: str

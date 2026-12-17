import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from app.core.entities import User
from app.core.errors import (
    Forbidden,
    InvalidInput,
    Unauthenticated,
    Unavailable,
)
from app.core.ports import PasswordHasher
from app.core.time import as_utc
from app.core.types import AppConfig

from .ports import AuthRepository
from .services import registration_fields


class IdentityService:
    def __init__(self, repo: AuthRepository, hasher: PasswordHasher, config: AppConfig):
        self.repo = repo
        self.hasher = hasher
        self.config = config

    def current_user(self, user_id: object, auth_version: object) -> User | None:
        user = self.repo.user(user_id) if isinstance(user_id, int) else None
        return user if user and not user.is_blocked and auth_version == user.auth_version else None

    def signup_open(self) -> bool:
        return self.repo.signup_setting()

    def login(self, identifier: str, password: str) -> User:
        user = self.repo.user_by_identifier(identifier.strip().lower())
        if not user or user.is_blocked or not self.hasher.verify(password, user.password_hash):
            raise Unauthenticated("invalid_credentials")
        return user

    def register(self, email: str, name: str, password: str, account_role: str) -> User:
        if not self.signup_open():
            raise Forbidden("registration_closed")
        email, name = registration_fields(email, name, password, account_role)
        if self.repo.user_by_email(email):
            raise InvalidInput("email_taken")
        user = self.repo.create_user(
            email=email,
            name=name,
            role=account_role,
            password_hash=self.hasher.hash(password),
        )
        self.repo.commit()
        return user

    def request_password_reset(self, email: str) -> tuple[str, str] | None:
        if not self.config.smtp_ready:
            raise Unavailable("password_reset_unavailable")
        email = email.strip().lower()
        user = self.repo.user_by_email(email)
        if user is None or user.is_blocked:
            return None
        now = datetime.now(timezone.utc)
        recent = any(
            as_utc(item.expires_at) > now + timedelta(minutes=25)
            for item in self.repo.active_resets(user.id)
        )
        if recent:
            return None
        token = secrets.token_urlsafe(32)
        self.repo.create_reset(
            user.id,
            hashlib.sha256(token.encode()).hexdigest(),
            now + timedelta(minutes=30),
        )
        self.repo.commit()
        return email, token

    def confirm_password_reset(self, token: str, password: str) -> None:
        if len(password) < 10:
            raise InvalidInput("password_too_short")
        reset = self.repo.reset_by_hash(hashlib.sha256(token.encode()).hexdigest())
        if not reset or as_utc(reset.expires_at) < datetime.now(timezone.utc):
            raise InvalidInput("invalid_reset_link")
        self.repo.change_password(reset.user_id, self.hasher.hash(password))
        self.repo.use_reset(reset.id)
        self.repo.commit()

    def recover_with_code(
        self, username: str, code: str, new_password: str
    ) -> None:
        if len(new_password) < 10:
            raise InvalidInput("password_too_short")
        user = self.repo.user_by_username(username.strip().lower())
        code_hash = hashlib.sha256(code.strip().encode()).hexdigest()
        if (
            not user or user.is_blocked or user.email is not None
            or user.must_change_password
            or not self.repo.consume_recovery_code(user.id, code_hash)
        ):
            raise InvalidInput("invalid_recovery_code")
        self.repo.change_password(user.id, self.hasher.hash(new_password))
        self.repo.commit()

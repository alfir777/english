from datetime import datetime
from typing import Protocol

from app.core.entities import PasswordReset, User


class AuthRepository(Protocol):
    def user(self, user_id: int) -> User | None: ...

    def user_by_identifier(self, identifier: str) -> User | None: ...

    def user_by_email(self, email: str) -> User | None: ...

    def create_user(
        self,
        *,
        email: str | None = None,
        username: str | None = None,
        name: str,
        role: str,
        password_hash: str,
        parent_id: int | None = None,
        is_superuser: bool = False,
    ) -> User: ...

    def change_password(self, user_id: int, password_hash: str) -> None: ...

    def signup_setting(self) -> bool: ...

    def active_resets(self, user_id: int) -> list[PasswordReset]: ...

    def reset_by_hash(self, token_hash: str) -> PasswordReset | None: ...

    def create_reset(
        self, user_id: int, token_hash: str, expires_at: datetime
    ) -> None: ...

    def use_reset(self, reset_id: int) -> None: ...

    def commit(self) -> None: ...

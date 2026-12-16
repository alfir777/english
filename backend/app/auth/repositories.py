from datetime import datetime

from sqlalchemy import select

from app.auth.models import PasswordResetModel, Setting, UserModel
from app.core.entities import PasswordReset, User


def user_value(item: UserModel | None) -> User | None:
    if item is None:
        return None
    return User(
        id=item.id,
        email=item.email,
        username=item.username,
        password_hash=item.password_hash,
        name=item.name,
        role=item.role,
        is_superuser=item.is_superuser,
        is_blocked=item.is_blocked,
        parent_id=item.parent_id,
        level=item.level,
        auth_version=item.auth_version,
    )


class AuthRepositoryMixin:
    def user(self, user_id: int) -> User | None:
        return user_value(self.db.get(UserModel, user_id))

    def user_by_identifier(self, identifier: str) -> User | None:
        item = self.db.scalar(
            select(UserModel).where(
                (UserModel.email == identifier) | (UserModel.username == identifier)
            )
        )
        return user_value(item)

    def user_by_email(self, email: str) -> User | None:
        return user_value(
            self.db.scalar(select(UserModel).where(UserModel.email == email))
        )

    def user_by_username(self, username: str) -> User | None:
        return user_value(
            self.db.scalar(select(UserModel).where(UserModel.username == username))
        )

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
    ) -> User:
        item = UserModel(
            email=email,
            username=username,
            name=name,
            role=role,
            password_hash=password_hash,
            parent_id=parent_id,
            is_superuser=is_superuser,
        )
        self.db.add(item)
        self.db.flush()
        return user_value(item)

    def change_password(self, user_id: int, password_hash: str) -> None:
        item = self.db.get(UserModel, user_id)
        item.password_hash = password_hash
        item.auth_version += 1

    def signup_setting(self) -> bool:
        item = self.db.get(Setting, "signup_open")
        return bool(item and item.value == "true")

    def set_signup_setting(self, opened: bool) -> None:
        item = self.db.get(Setting, "signup_open")
        if item is None:
            item = Setting(key="signup_open", value="false")
            self.db.add(item)
        item.value = "true" if opened else "false"

    def active_resets(self, user_id: int) -> list[PasswordReset]:
        items = self.db.scalars(
            select(PasswordResetModel).where(
                PasswordResetModel.user_id == user_id, PasswordResetModel.used.is_(False)
            )
        ).all()
        return [
            PasswordReset(
                id=x.id, user_id=x.user_id, expires_at=x.expires_at, used=x.used
            )
            for x in items
        ]

    def reset_by_hash(self, token_hash: str) -> PasswordReset | None:
        item = self.db.scalar(
            select(PasswordResetModel).where(
                PasswordResetModel.token_hash == token_hash,
                PasswordResetModel.used.is_(False),
            )
        )
        return (
            PasswordReset(
                id=item.id,
                user_id=item.user_id,
                expires_at=item.expires_at,
                used=item.used,
            )
            if item
            else None
        )

    def create_reset(self, user_id: int, token_hash: str, expires_at: datetime) -> None:
        self.db.add(
            PasswordResetModel(
                user_id=user_id, token_hash=token_hash, expires_at=expires_at
            )
        )

    def use_reset(self, reset_id: int) -> None:
        self.db.get(PasswordResetModel, reset_id).used = True

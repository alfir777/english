from typing import Protocol

from app.core.entities import User


class FamilyRepository(Protocol):
    def user(self, user_id: int) -> User | None: ...

    def user_by_username(self, username: str) -> User | None: ...

    def create_user(
        self,
        *,
        email: str | None = None,
        username: str | None = None,
        name: str,
        role: str,
        password_hash: str,
        parent_id: int | None = None,
    ) -> User: ...

    def change_password(self, user_id: int, password_hash: str) -> None: ...

    def children(self, parent_id: int) -> list[User]: ...

    def progress(self, learner_id: int) -> dict[int, dict[str, int]]: ...

    def commit(self) -> None: ...

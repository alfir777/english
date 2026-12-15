from app.core.entities import User
from app.core.errors import InvalidInput, NotFound
from app.core.ports import PasswordHasher
from app.core.rules import require_role
from app.core.serializers import public_user

from .ports import FamilyRepository
from .services import child_fields


class FamilyService:
    def __init__(
        self, repo: FamilyRepository, hasher: PasswordHasher
    ):
        self.repo = repo
        self.hasher = hasher

    def children(self, parent: User | None) -> dict:
        parent = require_role(parent, "parent")
        return {
            "children": [
                {**public_user(child), "progress": self.repo.progress(child.id)}
                for child in self.repo.children(parent.id)
            ]
        }

    def create_child(
        self,
        parent: User | None,
        *,
        name: str,
        username: str,
        password: str,
        parent_confirmed: bool,
    ) -> User:
        parent = require_role(parent, "parent")
        name, username = child_fields(name, username, password, parent_confirmed)
        if self.repo.user_by_username(username):
            raise InvalidInput("username_taken")
        child = self.repo.create_user(
            username=username,
            name=name,
            role="child",
            password_hash=self.hasher.hash(password),
            parent_id=parent.id,
        )
        self.repo.commit()
        return child

    def change_child_password(
        self, parent: User | None, child_id: int, password: str
    ) -> None:
        parent = require_role(parent, "parent")
        child = self.repo.user(child_id)
        if not child or child.parent_id != parent.id or child.role != "child":
            raise NotFound("child_not_found")
        if len(password) < 10:
            raise InvalidInput("password_too_short")
        self.repo.change_password(child.id, self.hasher.hash(password))
        self.repo.commit()

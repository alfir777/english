from sqlalchemy import select

from app.auth.models import UserModel
from app.auth.repositories import user_value
from app.core.entities import User


class FamilyRepositoryMixin:
    def children(self, parent_id: int) -> list[User]:
        return [
            user_value(x)
            for x in self.db.scalars(
                select(UserModel)
                .where(UserModel.parent_id == parent_id)
                .order_by(UserModel.name)
            ).all()
        ]

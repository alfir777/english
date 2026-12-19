from typing import Literal

from pydantic import ConfigDict, Field

from app.core.schemas import CsrfBody


class AdminBody(CsrfBody):
    model_config = ConfigDict(extra="forbid")


class CreateUserBody(AdminBody):
    email: str = Field(min_length=3, max_length=320)
    name: str = Field(min_length=1, max_length=120)
    role: Literal["adult", "parent", "teacher"]
    password: str = Field(min_length=12)


class UpdateUserBody(AdminBody):
    name: str | None = Field(default=None, max_length=120)
    role: Literal["adult", "parent", "teacher", "child"] | None = None
    is_blocked: bool | None = None


class ImpersonationBody(AdminBody):
    reason: str = Field(min_length=10, max_length=500)


class LessonStatusBody(AdminBody):
    status: Literal["draft", "published", "archived"]

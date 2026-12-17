"""Persistence-independent values used by application scenarios."""

from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class User:
    id: int
    email: str | None
    username: str | None
    password_hash: str
    name: str
    role: str
    is_superuser: bool
    is_blocked: bool
    parent_id: int | None
    level: str
    auth_version: int
    must_change_password: bool
    provisioned_by_tutor_id: int | None


@dataclass(frozen=True)
class Exercise:
    id: int
    lesson_id: int
    position: int
    kind: str
    prompt: str
    options: list[str]
    answer: str
    explanation: str
    lesson_published: bool = False


@dataclass(frozen=True)
class Lesson:
    id: int
    level: str
    position: int
    title: str
    objective: str
    theory: str
    adult_examples: str
    child_examples: str
    homework: str
    published: bool
    exercises: tuple[Exercise, ...]
    archived: bool = False


@dataclass(frozen=True)
class Assignment:
    id: int
    learner_id: int
    teacher_id: int
    lesson_id: int
    lesson_title: str
    homework: str
    learner_name: str
    feedback: str
    submission: str | None


@dataclass(frozen=True)
class Attempt:
    exercise_id: int
    response: str
    correct: bool


@dataclass(frozen=True)
class PasswordReset:
    id: int
    user_id: int
    expires_at: datetime
    used: bool


@dataclass(frozen=True)
class IssueReport:
    id: int
    user_name: str
    message: str

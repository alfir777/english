import pytest
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.admin.use_cases import AdminService
from app.auth.schemas import RegisterBody
from app.auth.use_cases import IdentityService
from app.core.database import Base
from app.core.errors import Forbidden, InvalidInput, NotFound
from app.core.security import hasher
from app.core.types import AppConfig
from app.families.use_cases import FamilyService
from app.repositories import SqlAlchemyRepository
from app.teaching.use_cases import TeacherService


def test_registration_schema_allows_only_public_account_roles():
    body = {
        "csrf": "token", "email": "tutor@example.com", "name": "Tutor",
        "password": "teacher-password-123", "role": "teacher",
    }
    assert RegisterBody.model_validate(body).role == "teacher"
    with pytest.raises(ValidationError):
        RegisterBody.model_validate({**body, "role": "child"})
    with pytest.raises(ValidationError):
        RegisterBody.model_validate({**body, "is_superuser": True})


def test_teacher_registration_uses_an_unprivileged_account():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    config = AppConfig(production=False, smtp_ready=True)
    with Session(engine) as db:
        repo = SqlAlchemyRepository(db)
        identity = IdentityService(repo, hasher, config)
        teaching = TeacherService(repo, config)
        admin = AdminService(repo, hasher)

        with pytest.raises(Forbidden):
            identity.register("tutor@example.com", "Tutor", "teacher-password-123", "teacher")
        repo.set_signup_setting(True)
        repo.commit()

        tutor = identity.register("tutor@example.com", "Tutor", "teacher-password-123", "teacher")
        assert tutor.role == "teacher"
        assert tutor.is_superuser is False
        assert identity.login("tutor@example.com", "teacher-password-123").id == tutor.id
        dashboard = teaching.dashboard(tutor)
        assert dashboard["learners"] == dashboard["assignments"] == []
        assert dashboard["registrations"] is None
        assert dashboard["signup_open"] is None
        with pytest.raises(Forbidden):
            admin.users(tutor, "", 10, 0)
        with pytest.raises(Forbidden):
            teaching.toggle_signup(tutor, False)

        adult = identity.register("adult@example.com", "Adult", "adult-password-123", "adult")
        parent = identity.register("parent@example.com", "Parent", "parent-password-123", "parent")
        child = FamilyService(repo, hasher).create_child(
            parent, name="Child", username="child_one",
            password="child-password-123", parent_confirmed=True,
        )
        assert adult.role == "adult" and parent.role == "parent" and child.role == "child"
        with pytest.raises(NotFound):
            teaching.assign(tutor, adult.id, 1)
        with pytest.raises(InvalidInput):
            identity.register("wrong@example.com", "Wrong", "teacher-password-123", "superuser")
    engine.dispose()

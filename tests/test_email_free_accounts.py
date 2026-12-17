"""Email-free provisioning keeps the teacher's student card and consent boundary."""

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.auth.dependencies import current_user
from app.auth.models import UserModel
from app.auth.use_cases import IdentityService
from app.core.database import Base
from app.core.errors import Forbidden, InvalidInput, NotFound, Unauthenticated
from app.core.security import hasher
from app.core.types import AppConfig
from app.repositories import SqlAlchemyRepository
from app.teaching.students import StudentService


def test_teacher_provisioning_requires_activation_and_preserves_card():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        teacher = UserModel(name="Tutor", role="teacher", password_hash="unused")
        other = UserModel(name="Other", role="teacher", password_hash="unused")
        db.add_all([teacher, other])
        db.commit()
        repo = SqlAlchemyRepository(db)
        students = StudentService(repo, hasher)
        identity = IdentityService(repo, hasher, AppConfig(False, False))
        profile = students.create(repo.user(teacher.id), "Alias", "B1", "History")
        profile_id = profile["id"]
        students.add_note(repo.user(teacher.id), profile_id, "First lesson")
        with pytest.raises(NotFound):
            students.provision(repo.user(other.id), profile_id, "alias_one")
        issued = students.provision(repo.user(teacher.id), profile_id, "  Alias_One  ")
        assert issued["username"] == "alias_one"
        assert issued["temporary_password"] not in db.query(UserModel).filter_by(username="alias_one").one().password_hash
        assert db.query(UserModel).filter_by(email=None).count() == 3
        assert students.detail(repo.user(teacher.id), profile_id)["status"] == "pending_activation"
        with pytest.raises(InvalidInput):
            students.provision(repo.user(teacher.id), profile_id, "another_login")
        replacement = students.reset_pending_password(repo.user(teacher.id), profile_id)
        with pytest.raises(Unauthenticated):
            identity.login("alias_one", issued["temporary_password"])
        pending = identity.login("ALIAS_ONE", replacement["temporary_password"])
        assert pending.must_change_password
        with pytest.raises(Forbidden):
            current_user(pending)
        assert not repo.active_link(teacher.id, pending.id)
        with pytest.raises(InvalidInput):
            students.activate(pending, "new-password-123", False)
        with pytest.raises(InvalidInput):
            students.activate(pending, replacement["temporary_password"], True)
        activated = students.activate(pending, "new-password-123", True)
        assert activated["user"].id == pending.id
        assert not activated["user"].must_change_password
        assert current_user(activated["user"]).id == pending.id
        assert len(activated["recovery_codes"]) == 8
        assert repo.active_link(teacher.id, pending.id)
        detail = students.detail(repo.user(teacher.id), profile_id)
        assert detail["id"] == profile_id
        assert detail["timeline"][0]["text"] == "First lesson"
        assert detail["notes"] == "History"
        assert detail["status"] == "connected"
        with pytest.raises(Forbidden):
            students.reset_pending_password(repo.user(teacher.id), profile_id)
        with pytest.raises(NotFound):
            students.reset_pending_password(repo.user(other.id), profile_id)
        with pytest.raises(Unauthenticated):
            identity.login("alias_one", replacement["temporary_password"])
        code = activated["recovery_codes"][0]
        identity.recover_with_code("ALIAS_ONE", code, "recovered-password-123")
        assert identity.login("alias_one", "recovered-password-123").id == pending.id
        with pytest.raises(InvalidInput):
            identity.recover_with_code("alias_one", code, "another-password-123")
    engine.dispose()


def test_invitation_self_registration_uses_existing_profile_without_email():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        teacher = UserModel(name="Tutor", role="teacher", password_hash="unused")
        db.add(teacher)
        db.commit()
        repo = SqlAlchemyRepository(db)
        students = StudentService(repo, hasher)
        profile = students.create(repo.user(teacher.id), "Private card", "A2", "Notes")
        students.add_note(repo.user(teacher.id), profile["id"], "Existing history")
        invitation = students.invite(repo.user(teacher.id), profile["id"])
        with pytest.raises(InvalidInput):
            students.register_invited(
                invitation["token"], "Learner", "learner_one",
                "chosen-password-123", None, False,
            )
        created = students.register_invited(
            invitation["token"], "Learner", "  Learner_One ",
            "chosen-password-123", "", True,
        )
        assert created["profile_id"] == profile["id"]
        assert created["user"].email is None
        assert created["user"].username == "learner_one"
        assert len(created["recovery_codes"]) == 8
        detail = students.detail(repo.user(teacher.id), profile["id"])
        assert detail["status"] == "connected"
        assert detail["timeline"][0]["text"] == "Existing history"
        assert len(students.list_students(repo.user(teacher.id))) == 1
        with pytest.raises(NotFound):
            students.register_invited(
                invitation["token"], "Again", "learner_two",
                "chosen-password-123", None, True,
            )
        assert db.query(UserModel).count() == 2
    engine.dispose()


def test_invitation_registration_accepts_optional_email_and_unique_login():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        teacher = UserModel(name="Tutor", role="teacher", password_hash="unused")
        existing = UserModel(
            name="Existing", role="adult", username="taken_name", password_hash="unused"
        )
        db.add_all([teacher, existing])
        db.commit()
        repo = SqlAlchemyRepository(db)
        students = StudentService(repo, hasher)
        profile = students.create(repo.user(teacher.id), "Alias", "A1", "")
        token = students.invite(repo.user(teacher.id), profile["id"])["token"]
        with pytest.raises(InvalidInput):
            students.register_invited(
                token, "Learner", "TAKEN_NAME", "password-12345", None, True
            )
        with pytest.raises(InvalidInput):
            students.register_invited(
                token, "Learner", "fresh_name", "password-12345", "invalid", True
            )
        created = students.register_invited(
            token, "Learner", "FRESH_NAME", "password-12345",
            "  Learner@Example.COM  ", True,
        )
        assert created["user"].email == "learner@example.com"
        assert created["user"].username == "fresh_name"
        assert created["recovery_codes"] == []
        assert students.detail(repo.user(teacher.id), profile["id"])["status"] == "connected"
    engine.dispose()

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.auth.models import UserModel
from app.core.database import Base
from app.core.errors import Forbidden, InvalidInput, NotFound
from app.repositories import SqlAlchemyRepository
from app.teaching.models import StudentInvitationModel, TutorStudentLinkModel
from app.teaching.students import StudentService


def test_local_profile_invitation_linking_revocation_and_isolation():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        tutor = UserModel(name="Tutor", role="teacher", password_hash="unused")
        other = UserModel(name="Other tutor", role="teacher", password_hash="unused")
        adult = UserModel(name="Learner", role="adult", password_hash="unused")
        parent = UserModel(name="Parent", role="parent", password_hash="unused")
        child = UserModel(name="Child", role="child", parent_id=None, password_hash="unused")
        db.add_all([tutor, other, adult, parent, child])
        db.flush()
        child.parent_id = parent.id
        db.commit()

        repo = SqlAlchemyRepository(db)
        service = StudentService(repo)
        tutor_user, other_user = repo.user(tutor.id), repo.user(other.id)
        adult_user, parent_user = repo.user(adult.id), repo.user(parent.id)

        profile = service.create(tutor_user, "Alias", "A0", "Initial notes")
        profile_id = profile["id"]
        assert profile["level"] == "A0"
        assert profile["account_id"] is None
        assert profile["status"] == "local"
        assert db.query(UserModel).count() == 5
        assert repo.has_role_dependencies(tutor.id)
        assert service.list_students(other_user) == []
        with pytest.raises(NotFound):
            service.detail(other_user, profile_id)
        with pytest.raises(NotFound):
            service.edit(other_user, profile_id, "Stolen", "A1", "")
        with pytest.raises(NotFound):
            service.invite(other_user, profile_id)

        service.add_note(tutor_user, profile_id, "First lesson notes")
        assert service.detail(tutor_user, profile_id)["timeline"][0]["text"] == "First lesson notes"
        first = service.invite(tutor_user, profile_id)
        with pytest.raises(InvalidInput):
            service.invite(tutor_user, profile_id)
        assert service.invitation_preview(first["token"])["status"] == "pending"
        second = service.invite(tutor_user, profile_id, reissue=True)
        assert service.invitation_preview(first["token"])["status"] == "revoked"
        assert service.invitation_preview(second["token"])["student_name"] == "Alias"
        service.revoke_invitation(tutor_user, profile_id, second["id"])
        assert service.invitation_preview(second["token"])["status"] == "revoked"
        second = service.invite(tutor_user, profile_id)
        with pytest.raises(Forbidden):
            service.accept(parent_user, second["token"], None)

        accepted = service.accept(adult_user, second["token"], None)
        assert accepted["profile_id"] == profile_id
        detail = service.detail(tutor_user, profile_id)
        assert detail["account_id"] == adult.id
        assert detail["name"] == "Alias"
        assert detail["notes"] == "Initial notes"
        assert detail["timeline"][0]["text"] == "First lesson notes"
        assert detail["status"] == "connected"
        assert repo.active_link(tutor.id, adult.id)
        with pytest.raises(NotFound):
            service.accept(adult_user, second["token"], None)
        assert service.invitation_preview(second["token"])["status"] == "accepted"

        assert service.connections(adult_user)[0]["profile_id"] == profile_id
        service.revoke_my_link(adult_user, profile_id)
        assert service.detail(tutor_user, profile_id)["status"] == "disconnected"
        assert not repo.active_link(tutor.id, adult.id)
        renewed = service.invite(tutor_user, profile_id)
        assert service.accept(adult_user, renewed["token"], None)["profile_id"] == profile_id
        assert service.detail(tutor_user, profile_id)["status"] == "connected"

        service.archive(tutor_user, profile_id, True)
        assert service.detail(tutor_user, profile_id)["archived"]
        assert service.detail(tutor_user, profile_id)["status"] == "disconnected"
        with pytest.raises(Forbidden):
            service.invite(tutor_user, profile_id)
        service.archive(tutor_user, profile_id, False)
        assert service.detail(tutor_user, profile_id)["id"] == profile_id
    engine.dispose()


def test_parent_acceptance_expiry_and_account_conflicts():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        tutor = UserModel(name="Tutor", role="teacher", password_hash="unused")
        parent = UserModel(name="Parent", role="parent", password_hash="unused")
        outsider = UserModel(name="Other parent", role="parent", password_hash="unused")
        child = UserModel(name="Child", role="child", password_hash="unused")
        db.add_all([tutor, parent, outsider, child])
        db.flush()
        child.parent_id = parent.id
        db.commit()
        repo = SqlAlchemyRepository(db)
        service = StudentService(repo)
        teacher, parent_user, outsider_user = (
            repo.user(tutor.id), repo.user(parent.id), repo.user(outsider.id)
        )
        profile = service.create(teacher, "Child's card", "A2", "")
        token = service.invite(teacher, profile["id"])["token"]
        with pytest.raises(NotFound):
            service.accept(outsider_user, token, child.id)
        assert service.accept(parent_user, token, child.id)["profile_id"] == profile["id"]
        link = db.query(TutorStudentLinkModel).one()
        assert link.approved_by_user_id == parent.id
        assert service.connections(parent_user)[0]["student_name"] == "Child's card"
        assert service.connections(outsider_user) == []

        other_profile = service.create(teacher, "Duplicate", "A1", "")
        other_token = service.invite(teacher, other_profile["id"])["token"]
        with pytest.raises(InvalidInput):
            service.accept(parent_user, other_token, child.id)

        expiring = service.create(teacher, "Expired", "A1", "")
        expired_token = service.invite(teacher, expiring["id"])["token"]
        invite = db.query(StudentInvitationModel).filter_by(token=expired_token).one()
        invite.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        db.commit()
        assert service.invitation_preview(expired_token)["status"] == "expired"
        with pytest.raises(NotFound):
            service.accept(parent_user, expired_token, child.id)
    engine.dispose()

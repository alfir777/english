import hashlib
import secrets
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from starlette.requests import Request

from app.admin.access_contexts import AccessContextService
from app.admin.models import AccessContextModel, AdminAuditEventModel
from app.auth.access_contexts import restore_access_session
from app.auth.dependencies import check_csrf, session_user
from app.auth.models import UserModel
from app.auth.use_cases import IdentityService
from app.core.database import Base
from app.core.errors import Forbidden, NotFound
from app.core.security import hasher
from app.core.types import AppConfig
from app.repositories import SqlAlchemyRepository
from app.teaching.models import StudentProfileModel, TutorStudentLinkModel


def request_with_session(values: dict) -> Request:
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "http",
        "path": "/api/v1/session",
        "raw_path": b"/api/v1/session",
        "query_string": b"",
        "headers": [],
        "client": ("127.0.0.1", 1234),
        "server": ("test", 80),
        "session": values,
    }
    return Request(scope)


def setup_repo():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    db = Session(engine)
    repo = SqlAlchemyRepository(db)
    admin_model = UserModel(
        name="Administrator", role="teacher", is_superuser=True,
        password_hash="unused",
    )
    teacher_model = UserModel(name="Teacher", role="teacher", password_hash="unused")
    student_model = UserModel(name="Student", role="adult", password_hash="unused")
    parent_model = UserModel(name="Parent", role="parent", password_hash="unused")
    db.add_all([admin_model, teacher_model, student_model, parent_model])
    db.flush()
    return engine, db, repo, admin_model, teacher_model, student_model, parent_model


def test_admin_impersonation_is_limited_audited_and_restores_after_expiry():
    engine, db, repo, admin, _, student, parent = setup_repo()
    admin_user = repo.user(admin.id)
    service = AccessContextService(repo)
    token = secrets.token_urlsafe(32)
    started = service.start_impersonation(
        admin_user, student.id, "Investigate a reported dashboard issue", hashlib.sha256(token.encode()).hexdigest()
    )
    assert started["context"].expires_at - started["context"].started_at == timedelta(minutes=30)
    assert repo.access_context(hashlib.sha256(token.encode()).hexdigest()) is not None
    assert repo.access_context(token) is None
    with pytest.raises(Forbidden):
        service.start_impersonation(
            admin_user, parent.id, "Investigate the dashboard issue", "other-hash"
        )

    context_session = {
        "csrf": "csrf-value",
        "user_id": student.id,
        "auth_version": student.auth_version,
        "access_context_token": token,
        "context_mode": "admin_impersonation",
        "context_actor_id": admin.id,
        "context_actor_auth_version": admin.auth_version,
        "context_target_id": student.id,
    }
    identity = IdentityService(repo, hasher, AppConfig(False, False))
    request = request_with_session(context_session)
    assert session_user(request, identity, repo).id == student.id
    assert request.state.access_mode["type"] == "admin_impersonation"

    stored = repo.access_context(hashlib.sha256(token.encode()).hexdigest())
    stored.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    db.commit()
    assert session_user(request, identity, repo).id == admin.id
    assert request.session["user_id"] == admin.id
    assert "access_context_token" not in request.session
    assert db.scalar(
        select(AdminAuditEventModel.action).where(
            AdminAuditEventModel.action == "user.impersonation_started"
        )
    )
    assert db.scalar(
        select(AccessContextModel.ended_at).where(AccessContextModel.id == started["context"].id)
    ) is not None

    exit_token = secrets.token_urlsafe(32)
    exit_context = service.start_impersonation(
        admin_user,
        student.id,
        "Verify restoring the administrator session",
        hashlib.sha256(exit_token.encode()).hexdigest(),
    )["context"]
    service.end(exit_context, admin.id)
    restore_access_session(context_session, admin_user)
    assert context_session["user_id"] == admin.id
    assert "access_context_token" not in context_session
    db.close()
    engine.dispose()


def test_teacher_preview_uses_only_owned_active_student_and_is_read_only():
    engine, db, repo, _, teacher, student, _ = setup_repo()
    teacher_user = repo.user(teacher.id)
    profile = repo.create_student_profile(teacher.id, "Learner card", "A2", "Lesson note")
    assert repo.claim_student_profile(profile.id, student.id)
    repo.activate_link(teacher.id, student.id, student.id)
    repo.commit()
    token = secrets.token_urlsafe(32)
    result = AccessContextService(repo).start_teacher_preview(
        teacher_user, profile.id, hashlib.sha256(token.encode()).hexdigest()
    )
    context_session = {
        "csrf": "csrf-value",
        "user_id": student.id,
        "auth_version": student.auth_version,
        "access_context_token": token,
        "context_mode": "teacher_preview",
        "context_actor_id": teacher.id,
        "context_actor_auth_version": teacher.auth_version,
        "context_target_id": student.id,
        "context_profile_id": profile.id,
    }
    request = request_with_session(context_session)
    identity = IdentityService(repo, hasher, AppConfig(False, False))
    assert session_user(request, identity, repo).id == student.id
    assert request.state.access_mode["profile_id"] == profile.id
    with pytest.raises(Forbidden, match="preview_read_only"):
        check_csrf(request, "csrf-value")

    repo.revoke_link(teacher.id, student.id)
    repo.commit()
    assert session_user(request, identity, repo).id == teacher.id
    assert request.state.access_mode is None
    assert result["context"].mode == "teacher_preview"
    assert db.query(TutorStudentLinkModel).one().status == "revoked"
    other_teacher = UserModel(
        name="Unrelated teacher", role="teacher", password_hash="unused"
    )
    db.add(other_teacher)
    db.flush()
    with pytest.raises(NotFound):
        AccessContextService(repo).start_teacher_preview(
            repo.user(other_teacher.id), profile.id, "another-hash"
        )
    db.close()
    engine.dispose()


def test_teacher_can_preview_local_card_without_creating_an_account():
    engine, db, repo, _, teacher, _, _ = setup_repo()
    teacher_user = repo.user(teacher.id)
    profile = repo.create_student_profile(teacher.id, "Local learner", "B1", "Notes")
    repo.commit()
    token = secrets.token_urlsafe(32)
    context = AccessContextService(repo).start_teacher_preview(
        teacher_user, profile.id, hashlib.sha256(token.encode()).hexdigest()
    )["context"]
    request = request_with_session({
        "user_id": teacher.id,
        "auth_version": teacher.auth_version,
        "access_context_token": token,
        "context_mode": "teacher_preview",
        "context_actor_id": teacher.id,
        "context_actor_auth_version": teacher.auth_version,
        "context_target_id": None,
        "context_profile_id": profile.id,
    })
    identity = IdentityService(repo, hasher, AppConfig(False, False))
    assert session_user(request, identity, repo).id == teacher.id
    assert request.state.access_mode["target_name"] == "Local learner"
    assert db.query(UserModel).count() == 4
    assert db.get(StudentProfileModel, profile.id).account_id is None
    assert context.target_id is None
    db.close()
    engine.dispose()

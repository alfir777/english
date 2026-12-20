import asyncio

import pytest
from pydantic import ValidationError
from sqlalchemy import create_engine, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import Session

from app.admin.models import AdminAuditEventModel
from app.admin.schemas import CreateUserBody, UpdateUserBody
from app.admin.services import require_admin
from app.admin.use_cases import AdminService
from app.auth.models import UserModel
from app.auth.use_cases import IdentityService
from app.core.database import Base
from app.core.errors import Forbidden, Unauthenticated
from app.core.security import hasher
from app.core.types import AppConfig
from app.learning.library import LibraryService
from app.learning.use_cases import LearningService
from app.repositories import SqlAlchemyRepository
from app.teaching.models import TutorStudentLinkModel
from app.teaching.use_cases import TeacherService, create_teacher


def test_administrator_users_lessons_and_audit():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    config = AppConfig(production=False, smtp_ready=True)
    with Session(engine) as db:
        repo = SqlAlchemyRepository(db)
        admin = create_teacher(
            repo, hasher, "admin@example.com", "Admin", "admin-password-123",
            is_superuser=True,
        )
        tutor = create_teacher(
            repo, hasher, "tutor@example.com", "Tutor", "tutor-password-123"
        )
        service = AdminService(repo, hasher)
        teaching = TeacherService(repo, config)
        identity = IdentityService(repo, hasher, config)

        with pytest.raises(Forbidden):
            service.users(tutor, "", 50, 0)
        with pytest.raises(Forbidden):
            service.create_user(tutor, "x@example.com", "X", "adult", "long-password-123")
        assert require_admin(admin).id == admin.id
        assert service.overview(admin)["registrations"] == 0
        assert service.reports(admin) == []
        with pytest.raises(Forbidden):
            service.overview(tutor)

        created = service.create_user(
            admin, "student@example.com", "Student", "adult", "student-password-123"
        )
        assert created["is_superuser"] is False
        assert "password_hash" not in created
        assert "token" not in created
        assert len(service.users(admin, "student", 50, 0)) == 1
        assert len(service.users(admin, "", 50, 0, role="adult", status="active")) == 1
        assert service.users(admin, "", 50, 0, role="teacher")[0]["role"] == "teacher"
        with pytest.raises(ValidationError):
            UpdateUserBody.model_validate({"csrf": "x", "is_superuser": True})
        with pytest.raises(ValidationError):
            CreateUserBody.model_validate({
                "csrf": "x", "email": "evil@example.com", "name": "Evil",
                "role": "superuser", "password": "evil-password-123",
            })
        with pytest.raises(Forbidden):
            service.update_user(admin, admin.id, {"is_blocked": True})
        with pytest.raises(Forbidden):
            service.update_user(admin, admin.id, {"role": "adult"})

        service.update_user(admin, created["id"], {"is_blocked": True})
        assert len(service.users(admin, "", 50, 0, status="blocked")) == 1
        assert identity.current_user(created["id"], 0) is None
        with pytest.raises(Unauthenticated):
            identity.login("student@example.com", "student-password-123")
        service.update_user(admin, created["id"], {"is_blocked": False})
        assert identity.login("student@example.com", "student-password-123").id == created["id"]
        service.update_user(admin, created["id"], {"role": "teacher"})
        service.update_user(admin, created["id"], {"role": "adult"})
        db.add(TutorStudentLinkModel(
            tutor_id=tutor.id, student_id=created["id"],
            approved_by_user_id=created["id"], status="active",
        ))
        db.commit()
        with pytest.raises(Forbidden):
            service.update_user(admin, created["id"], {"role": "teacher"})

        fields = {
            "level": "A1", "position": 1, "title": "Hello", "objective": "Meet",
            "theory": "Theory", "adult_examples": "Adult", "child_examples": "Child",
            "homework": "Write", "published": False,
        }
        lesson_id = teaching.create_lesson(admin, fields)["id"]
        for prompt in ("First", "Second"):
            teaching.add_exercise(admin, lesson_id, {
                "kind": "text", "prompt": prompt, "options": [],
                "answer": "Answer", "explanation": "Explanation",
            })
        service.set_lesson_status(admin, lesson_id, "published")
        assert service.lesson(admin, lesson_id)["published"] is True
        service.set_lesson_status(admin, lesson_id, "archived")
        assert service.lesson(admin, lesson_id)["archived"] is True
        service.set_lesson_status(admin, lesson_id, "draft")
        assert service.lesson(admin, lesson_id)["archived"] is False
        service.delete_lesson(admin, lesson_id)
        assert repo.lesson(lesson_id) is None

        events = service.audit(admin, 50, 0)
        assert {item["action"] for item in events} >= {
            "user.created", "user.updated", "lesson.created",
            "exercise.created", "lesson.status_changed", "lesson.deleted",
        }
        for event in db.scalars(select(AdminAuditEventModel)).all():
            assert "password" not in str(event.details).lower()
            assert "token" not in str(event.details).lower()
    engine.dispose()


def test_archived_assigned_lesson_keeps_learner_access():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    config = AppConfig(production=False, smtp_ready=True)
    with Session(engine) as db:
        repo = SqlAlchemyRepository(db)
        admin = create_teacher(
            repo, hasher, "admin@example.com", "Admin", "admin-password-123",
            is_superuser=True,
        )
        learner = UserModel(
            email="learner@example.com", name="Learner", role="adult",
            password_hash="unused",
        )
        db.add(learner)
        db.flush()
        db.add(TutorStudentLinkModel(
            tutor_id=admin.id, student_id=learner.id,
            approved_by_user_id=learner.id, status="active",
        ))
        db.commit()
        teaching = TeacherService(repo, config)
        admin_service = AdminService(repo, hasher)
        learning = LearningService(repo)
        fields = {
            "level": "A1", "position": 1, "title": "Hello", "objective": "Meet",
            "theory": "Theory", "adult_examples": "Adult", "child_examples": "Child",
            "homework": "Write", "published": False,
        }
        lesson_id = teaching.create_lesson(admin, fields)["id"]
        for prompt in ("First", "Second"):
            teaching.add_exercise(admin, lesson_id, {
                "kind": "text", "prompt": prompt, "options": [],
                "answer": "Answer", "explanation": "Explanation",
            })
        admin_service.set_lesson_status(admin, lesson_id, "published")
        teaching.assign(admin, learner.id, lesson_id)
        admin_service.set_lesson_status(admin, lesson_id, "archived")
        assert learning.lesson(repo.user(learner.id), lesson_id)["archived"] is True
        assert learning.dashboard(repo.user(learner.id))["assignments"][0]["lesson_id"] == lesson_id
        with pytest.raises(Forbidden):
            teaching.edit_lesson(admin, lesson_id, fields)
        with pytest.raises(Forbidden):
            admin_service.delete_lesson(admin, lesson_id)
    engine.dispose()


def test_admin_status_action_publishes_block_material():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            repo = SqlAlchemyRepository(db)
            admin = create_teacher(
                repo, hasher, "admin@example.com", "Admin", "admin-password-123",
                is_superuser=True,
            )
            material = LibraryService(repo).create(admin, {
                "level": "A1", "category": "grammar", "topic": "Introductions",
                "title": "Hello", "content_blocks": [
                    {"type": "explanation", "heading": "Greeting", "text": "Say hello."},
                ],
            })

            result = AdminService(repo, hasher).set_lesson_status(
                admin, material["id"], "published"
            )

            assert result["published"] is True
    finally:
        engine.dispose()


def test_async_sqlalchemy_admin_repository():
    async def scenario():
        engine = create_async_engine("sqlite+aiosqlite:///:memory:")
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
        factory = async_sessionmaker(engine, expire_on_commit=False)
        async with factory() as db:
            def create_and_read(session):
                repo = SqlAlchemyRepository(session)
                admin = create_teacher(
                    repo, hasher, "async@example.com", "Admin",
                    "admin-password-123", is_superuser=True,
                )
                return AdminService(repo, hasher).users(admin, "", 10, 0)

            users = await db.run_sync(create_and_read)
            assert users[0]["email"] == "async@example.com"
            assert "password_hash" not in users[0]
        await engine.dispose()

    asyncio.run(scenario())

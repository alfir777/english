import json
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.auth.use_cases import IdentityService
from app.core.database import Base
from app.core.errors import NotFound
from app.core.security import hasher
from app.core.types import AppConfig
from app.families.use_cases import FamilyService
from app.learning.use_cases import LearningService, seed_lessons
from app.repositories import SqlAlchemyRepository
from app.teaching.models import TutorStudentLinkModel
from app.teaching.use_cases import TeacherService, create_teacher


def test_learning_use_cases_and_family_isolation():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    config = AppConfig(production=False, smtp_ready=True)
    with Session(engine) as db:
        repo = SqlAlchemyRepository(db)
        content = json.loads((Path(__file__).parents[1] / "backend/app/content.json").read_text(encoding="utf-8"))
        assert seed_lessons(repo, content) == 8
        assert seed_lessons(repo, content) == 0

        identity = IdentityService(repo, hasher, config)
        family = FamilyService(repo, hasher)
        learning = LearningService(repo)
        teaching = TeacherService(repo, config)
        teacher = create_teacher(repo, hasher, "teacher@example.com", "Teacher", "teacher-password-123", is_superuser=True)
        teaching.toggle_signup(teacher, True)
        parent = identity.register("parent@example.com", "Parent", "parent-password-123", "parent")
        child = family.create_child(parent, name="Child", username="child_one", password="child-password-123", parent_confirmed=True)
        db.add(TutorStudentLinkModel(tutor_id=teacher.id, student_id=child.id, approved_by_user_id=parent.id, status="active"))
        db.commit()
        other = identity.register("other@example.com", "Other", "other-password-123", "parent")
        assert family.children(other)["children"] == []
        try:
            family.change_child_password(other, child.id, "another-password-123")
        except NotFound:
            pass
        else:
            raise AssertionError("Another parent must not change the child's password")

        lesson = repo.lesson_at("A1", 1)
        assert lesson is not None
        teaching.edit_lesson(teacher, lesson.id, {
            "title": lesson.title, "objective": lesson.objective, "theory": lesson.theory,
            "adult_examples": lesson.adult_examples, "child_examples": lesson.child_examples,
            "homework": lesson.homework, "published": True,
        })
        exercise = repo.lesson(lesson.id).exercises[0]
        assert learning.submit_attempt(child, exercise.id, exercise.answer)["correct"]
        assert learning.dashboard(child)["progress"][lesson.id]["passed"] == 1
        teaching.assign(teacher, child.id, lesson.id)
        assignment = repo.assignments_for_learner(child.id)[0]
        learning.submit_homework(child, assignment.id, "Hello")
        teaching.feedback(teacher, assignment.id, "Good work")
        assert learning.dashboard(child)["assignments"][0]["feedback"] == "Good work"
        assert teaching.dashboard(teacher)["assignments"][0]["submission"] == "Hello"

        reset = identity.request_password_reset("teacher@example.com")
        assert reset is not None
        assert identity.request_password_reset("teacher@example.com") is None
        identity.confirm_password_reset(reset[1], "teacher-new-password-123")
        assert identity.login("teacher@example.com", "teacher-new-password-123").auth_version == 1
    engine.dispose()

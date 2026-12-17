import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.auth.models import UserModel
from app.core.database import Base
from app.core.errors import Forbidden, NotFound
from app.core.types import AppConfig
from app.learning.models import ExerciseModel, LessonModel
from app.learning.use_cases import LearningService
from app.reports.use_cases import ReportService
from app.repositories import SqlAlchemyRepository
from app.teaching.models import TutorStudentLinkModel
from app.teaching.use_cases import TeacherService


def test_tutor_queries_and_writes_require_an_active_link():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        tutor = UserModel(name="Tutor", role="teacher", password_hash="unused")
        other_tutor = UserModel(name="Other tutor", role="teacher", password_hash="unused")
        learner = UserModel(name="Learner", role="adult", password_hash="unused")
        stranger = UserModel(name="Stranger", role="adult", password_hash="unused")
        db.add_all([tutor, other_tutor, learner, stranger])
        db.flush()
        link = TutorStudentLinkModel(
            tutor_id=tutor.id,
            student_id=learner.id,
            approved_by_user_id=learner.id,
            status="active",
        )
        lesson = LessonModel(
            level="A1", position=1, title="Lesson", objective="Objective",
            theory="Theory", adult_examples="Adult", child_examples="Child",
            homework="Homework", published=True,
        )
        db.add_all([link, lesson])
        draft = LessonModel(
            level="A1", position=2, title="Draft", objective="Objective",
            theory="Theory", adult_examples="Adult", child_examples="Child",
            homework="", published=False,
        )
        db.add(draft)
        db.flush()
        db.add(ExerciseModel(
            lesson_id=lesson.id, position=1, kind="text", prompt="Question",
            options=[], answer="Answer", explanation="Explanation",
        ))
        db.commit()

        repo = SqlAlchemyRepository(db)
        service = TeacherService(repo, AppConfig(production=False, smtp_ready=True))
        reports = ReportService(repo)
        learning = LearningService(repo)
        tutor_user = repo.user(tutor.id)
        other_user = repo.user(other_tutor.id)
        learner_user = repo.user(learner.id)

        assert [item["id"] for item in service.dashboard(tutor_user)["learners"]] == [learner.id]
        assert service.dashboard(other_user)["learners"] == []
        assert [item["id"] for item in service.dashboard(tutor_user)["lessons"]] == [lesson.id]
        with pytest.raises(NotFound):
            learning.lesson(tutor_user, draft.id)
        with pytest.raises(NotFound):
            service.assign(tutor_user, stranger.id, lesson.id)
        with pytest.raises(NotFound):
            reports.report_issue(repo.user(stranger.id), "Private report", tutor.id)
        with pytest.raises(Forbidden):
            service.toggle_signup(tutor_user, True)
        with pytest.raises(Forbidden):
            service.edit_lesson(tutor_user, lesson.id, {"title": "Changed"})

        reports.report_issue(learner_user, "Report to tutor", tutor.id)
        reports.report_issue(repo.user(stranger.id), "General report")
        assert [item["message"] for item in service.dashboard(tutor_user)["reports"]] == ["Report to tutor"]
        service.assign(tutor_user, learner.id, lesson.id)
        assignment = repo.assignments_for_learner(learner.id)[0]
        assert [item["id"] for item in service.dashboard(tutor_user)["assignments"]] == [assignment.id]
        assert service.dashboard(tutor_user)["assignments"][0]["learner_id"] == learner.id
        assert service.dashboard(tutor_user)["assignments"][0]["lesson_id"] == lesson.id
        with pytest.raises(NotFound):
            service.feedback(other_user, assignment.id, "Wrong tutor")
        service.feedback(tutor_user, assignment.id, "Good")

        link.status = "revoked"
        db.commit()
        dashboard = service.dashboard(tutor_user)
        assert dashboard["learners"] == dashboard["assignments"] == dashboard["reports"] == []
        with pytest.raises(NotFound):
            service.assign(tutor_user, learner.id, lesson.id)
        with pytest.raises(NotFound):
            service.feedback(tutor_user, assignment.id, "Too late")
        assert repo.assignment(assignment.id).feedback == "Good"
    engine.dispose()

"""Teacher calendars keep local cards and enforce interval ownership."""

from datetime import date

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.auth.models import UserModel
from app.core.database import Base
from app.core.errors import Forbidden, InvalidInput, NotFound
from app.repositories import SqlAlchemyRepository
from app.teaching.schedule import ScheduleService, local_to_utc
from app.teaching.students import StudentService


def test_local_student_schedule_conflicts_moves_and_account_link():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        first = UserModel(name="First", role="teacher", password_hash="unused")
        second = UserModel(name="Second", role="teacher", password_hash="unused")
        learner = UserModel(name="Learner", role="adult", password_hash="unused")
        outsider = UserModel(name="Outsider", role="adult", password_hash="unused")
        db.add_all([first, second, learner, outsider])
        db.commit()
        repo = SqlAlchemyRepository(db)
        schedule = ScheduleService(repo)
        students = StudentService(repo)
        tutor = repo.user(first.id)
        other_tutor = repo.user(second.id)
        profile = students.create(tutor, "Local learner", "A1", "History")
        student_id = profile["id"]

        lesson = schedule.create(
            tutor, kind="lesson", profile_id=student_id, title="Grammar",
            notes="Bring worksheet", local_start="2026-12-18T10:00",
            duration_minutes=60, time_zone="Asia/Yekaterinburg",
        )
        assert lesson["starts_at"].startswith("2026-12-18T05:00:00")
        assert students.detail(tutor, student_id)["id"] == student_id
        with pytest.raises(InvalidInput, match="schedule_conflict"):
            schedule.create(
                tutor, kind="blocked", profile_id=None, title="Busy", notes="",
                local_start="2026-12-18T10:30", duration_minutes=30,
                time_zone="Asia/Yekaterinburg",
            )
        adjacent = schedule.create(
            tutor, kind="blocked", profile_id=None, title="Break", notes="",
            local_start="2026-12-18T11:00", duration_minutes=30,
            time_zone="Asia/Yekaterinburg",
        )
        with pytest.raises(InvalidInput, match="schedule_conflict"):
            schedule.move(
                tutor, lesson["id"], title="Grammar", notes="",
                local_start="2026-12-18T11:15", duration_minutes=60,
                time_zone="Asia/Yekaterinburg",
            )
        with pytest.raises(NotFound):
            schedule.move(
                other_tutor, lesson["id"], title="Other", notes="",
                local_start="2026-12-18T12:00", duration_minutes=60,
                time_zone="Asia/Yekaterinburg",
            )
        with pytest.raises(NotFound):
            schedule.create(
                other_tutor, kind="lesson", profile_id=student_id, title="Other",
                notes="", local_start="2026-12-18T12:00",
                duration_minutes=60, time_zone="Asia/Yekaterinburg",
            )
        assert schedule.learner_calendar(
            repo.user(learner.id), date(2026, 12, 18), date(2026, 12, 19), "UTC"
        ) == []
        assert repo.claim_student_profile(student_id, learner.id)
        repo.activate_link(first.id, learner.id, learner.id)
        repo.commit()
        visible = schedule.learner_calendar(
            repo.user(learner.id), date(2026, 12, 18), date(2026, 12, 19), "UTC"
        )
        assert [item["id"] for item in visible] == [lesson["id"]]
        assert visible[0]["teacher_name"] == "First"
        assert "notes" not in visible[0]
        assert schedule.learner_calendar(
            repo.user(outsider.id), date(2026, 12, 18), date(2026, 12, 19), "UTC"
        ) == []
        schedule.cancel(tutor, lesson["id"])
        assert schedule.learner_upcoming(repo.user(learner.id)) == []
        assert schedule.teacher_calendar(
            tutor, date(2026, 12, 18), date(2026, 12, 19), "UTC"
        )[0]["status"] == "cancelled"
        moved = schedule.move(
            tutor, adjacent["id"], title="Break", notes="",
            local_start="2026-12-18T10:30", duration_minutes=30,
            time_zone="Asia/Yekaterinburg",
        )
        assert moved["starts_at"].startswith("2026-12-18T05:30:00")
        repo.revoke_link(first.id, learner.id)
        repo.commit()
        assert schedule.learner_calendar(
            repo.user(learner.id), date(2026, 12, 18), date(2026, 12, 19), "UTC"
        ) == []
        with pytest.raises(Forbidden):
            schedule.teacher_upcoming(repo.user(learner.id))
    engine.dispose()


def test_local_time_rejects_dst_gaps_and_ambiguity():
    assert local_to_utc("2026-12-18T10:00", "Asia/Yekaterinburg").hour == 5
    with pytest.raises(InvalidInput, match="invalid_schedule_time"):
        local_to_utc("2026-03-08T02:30", "America/New_York")
    with pytest.raises(InvalidInput, match="invalid_schedule_time"):
        local_to_utc("2026-11-01T01:30", "America/New_York")
    with pytest.raises(InvalidInput, match="invalid_time_zone"):
        local_to_utc("2026-12-18T10:00", "Nowhere/Invalid")

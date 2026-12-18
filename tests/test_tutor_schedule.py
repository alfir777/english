"""Teacher calendars keep local cards and enforce interval ownership."""

from datetime import date, datetime, timezone

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.auth.models import UserModel
from app.core.database import Base
from app.core.errors import Forbidden, InvalidInput, NotFound, ScheduleConflict
from app.repositories import SqlAlchemyRepository
from app.teaching.schedule import ScheduleService, local_to_utc, recurring_local_to_utc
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
    assert recurring_local_to_utc(
        datetime(2026, 11, 1, 1, 30), "America/New_York",
    ) == datetime(2026, 11, 1, 5, 30, tzinfo=timezone.utc)
    assert recurring_local_to_utc(
        datetime(2026, 3, 8, 2, 30), "America/New_York",
    ) is None


def test_recurring_lessons_materialize_idempotently_and_keep_occurrence_exceptions():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        tutor_model = UserModel(name="Tutor", role="teacher", password_hash="unused")
        db.add(tutor_model)
        db.commit()
        repo = SqlAlchemyRepository(db)
        tutor = repo.user(tutor_model.id)
        student = StudentService(repo).create(tutor, "Learner", "A1", "")
        schedule = ScheduleService(repo)
        first = schedule.create(
            tutor, kind="lesson", profile_id=student["id"], title="Grammar",
            notes="", local_start="2026-12-21T15:00", duration_minutes=60,
            time_zone="Asia/Yekaterinburg",
            recurrence={
                "frequency": "WEEKLY", "interval": 1, "weekdays": ["MO"],
                "end_type": "count", "count": 3,
            },
        )
        assert first["is_recurring"] is True
        items = schedule.teacher_calendar(
            tutor, date(2026, 12, 21), date(2027, 1, 12), "Asia/Yekaterinburg",
        )
        assert len(items) == 3
        assert all(item["is_recurring"] for item in items)
        schedule.teacher_calendar(
            tutor, date(2026, 12, 21), date(2027, 1, 12), "Asia/Yekaterinburg",
        )
        assert len(repo.teacher_schedule_events(
            tutor.id, local_to_utc("2026-12-21T00:00", "Asia/Yekaterinburg"),
            local_to_utc("2027-01-12T00:00", "Asia/Yekaterinburg"),
        )) == 3
        schedule.move(
            tutor, items[0]["id"], title="Grammar", notes="",
            local_start="2026-12-21T16:00", duration_minutes=45,
            time_zone="Asia/Yekaterinburg",
        )
        moved = schedule.teacher_calendar(
            tutor, date(2026, 12, 21), date(2026, 12, 22), "Asia/Yekaterinburg",
        )
        assert moved[0]["starts_at"].startswith("2026-12-21T11:00:00")
        schedule.cancel(tutor, items[1]["id"])
        cancelled = schedule.teacher_calendar(
            tutor, date(2026, 12, 28), date(2026, 12, 29), "Asia/Yekaterinburg",
        )
        assert cancelled[0]["status"] == "cancelled"
    engine.dispose()


def test_recurring_series_reports_conflicting_occurrence_dates():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        model = UserModel(name="Tutor", role="teacher", password_hash="unused")
        db.add(model)
        db.commit()
        repo = SqlAlchemyRepository(db)
        tutor = repo.user(model.id)
        profile = StudentService(repo).create(tutor, "Learner", "A1", "")
        schedule = ScheduleService(repo)
        schedule.create(
            tutor, kind="blocked", profile_id=None, title="Unavailable", notes="",
            local_start="2026-12-28T15:00", duration_minutes=60,
            time_zone="Asia/Yekaterinburg",
        )
        with pytest.raises(ScheduleConflict) as error:
            schedule.create(
                tutor, kind="lesson", profile_id=profile["id"], title="Grammar",
                notes="", local_start="2026-12-21T15:00", duration_minutes=60,
                time_zone="Asia/Yekaterinburg",
                recurrence={
                    "frequency": "WEEKLY", "interval": 1, "weekdays": ["MO"],
                    "end_type": "count", "count": 3,
                },
            )
        assert error.value.conflicts[0]["requested_start"].startswith("2026-12-28T10:00:00")
    engine.dispose()

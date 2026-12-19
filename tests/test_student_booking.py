"""Student self-service booking respects availability and account ownership."""

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.auth.models import UserModel
from app.core.database import Base
from app.core.errors import InvalidInput, NotFound
from app.notifications.models import NotificationModel
from app.repositories import SqlAlchemyRepository
from app.teaching.booking import BookingService
from app.teaching.models import StudentProfileModel, TutorStudentLinkModel
from app.teaching.schedule import ScheduleService


def setup_booking():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    db = Session(engine)
    teacher = UserModel(name="Tutor", role="teacher", password_hash="unused")
    student = UserModel(name="Learner", role="adult", password_hash="unused")
    outsider = UserModel(name="Outsider", role="adult", password_hash="unused")
    parent = UserModel(name="Parent", role="parent", password_hash="unused")
    db.add_all([teacher, student, outsider, parent])
    db.flush()
    child = UserModel(name="Child", role="child", parent_id=parent.id, password_hash="unused")
    db.add(child)
    db.flush()
    profile = StudentProfileModel(
        tutor_id=teacher.id, account_id=student.id, name=student.name,
        level="A1", notes="", archived=False,
    )
    child_profile = StudentProfileModel(
        tutor_id=teacher.id, account_id=child.id, name=child.name,
        level="A1", notes="", archived=False,
    )
    db.add_all([profile, child_profile])
    db.flush()
    db.add_all([
        TutorStudentLinkModel(tutor_id=teacher.id, student_id=student.id,
                              approved_by_user_id=teacher.id, status="active"),
        TutorStudentLinkModel(tutor_id=teacher.id, student_id=child.id,
                              approved_by_user_id=parent.id, status="active"),
    ])
    db.commit()
    repo = SqlAlchemyRepository(db)
    service = BookingService(repo)
    teacher_user = repo.user(teacher.id)
    hours = [{"weekday": day, "start": "09:00", "end": "12:00"} for day in range(7)]
    service.save_settings(teacher_user, {
        "enabled": True, "time_zone": "UTC", "weekly_hours": hours,
        "exceptions": [], "duration_minutes": 60, "buffer_minutes": 15,
        "min_notice_minutes": 0, "horizon_days": 30,
        "cancel_notice_minutes": 0, "reschedule_notice_minutes": 0,
    })
    return engine, db, repo, service, teacher_user, repo.user(student.id), repo.user(outsider.id), repo.user(parent.id), child.id


def test_booking_uses_server_slots_and_prevents_duplicate_or_cross_teacher_access():
    engine, db, repo, service, teacher, student, outsider, _, _ = setup_booking()
    try:
        day = (datetime.now(timezone.utc) + timedelta(days=3)).date()
        availability = service.availability(student, teacher.id, day, day, "UTC")
        assert availability["slots"]
        first_slot = availability["slots"][0]
        created = service.book(student, teacher.id, first_slot["starts_at"], "UTC")
        assert created["event"]["starts_at"] == first_slot["starts_at"]
        with pytest.raises(InvalidInput, match="booking_slot_unavailable"):
            service.book(student, teacher.id, first_slot["starts_at"], "UTC")
        with pytest.raises(NotFound, match="active_teacher_connection_not_found"):
            service.availability(outsider, teacher.id, day, day, "UTC")
        assert db.scalar(select(NotificationModel).where(
            NotificationModel.recipient_id == teacher.id,
            NotificationModel.event_type == "lesson_booked",
        )) is not None
    finally:
        db.close()
        engine.dispose()


def test_parent_can_book_for_only_their_connected_child_and_cancel_or_reschedule():
    engine, db, repo, service, teacher, _, _, parent, child_id = setup_booking()
    try:
        day = (datetime.now(timezone.utc) + timedelta(days=3)).date()
        slots = service.availability(parent, teacher.id, day, day, "UTC", child_id)["slots"]
        assert slots
        booking = service.book(parent, teacher.id, slots[0]["starts_at"], "UTC", child_id)
        event_id = booking["event"]["id"]
        confirmed_recipients = set(
            db.scalars(
                select(NotificationModel.recipient_id).where(
                    NotificationModel.related_id == event_id,
                    NotificationModel.event_type == "lesson_booking_confirmed",
                )
            ).all()
        )
        assert confirmed_recipients == {parent.id, child_id}
        upcoming = ScheduleService(repo).learner_upcoming(parent, 5, child_id)
        assert [item["id"] for item in upcoming] == [event_id]
        next_slot = next(slot for slot in slots if slot["starts_at"] != slots[0]["starts_at"])
        moved = service.reschedule(parent, event_id, next_slot["starts_at"], "UTC", child_id)
        assert moved["event"]["starts_at"] == next_slot["starts_at"]
        assert service.cancel(parent, event_id, child_id) == {"cancelled": True}
        with pytest.raises(NotFound, match="booking_not_found"):
            service.cancel(parent, event_id, child_id)
        with pytest.raises(NotFound, match="active_teacher_connection_not_found"):
            service.availability(parent, teacher.id, day, day, "UTC", 999999)
    finally:
        db.close()
        engine.dispose()


def test_availability_converts_teacher_wall_time_to_learner_timezone():
    engine, db, repo, service, teacher, student, _, _, _ = setup_booking()
    try:
        service.save_settings(teacher, {
            "enabled": True, "time_zone": "Asia/Yekaterinburg",
            "weekly_hours": [{"weekday": day, "start": "09:00", "end": "11:00"} for day in range(7)],
            "exceptions": [], "duration_minutes": 60, "buffer_minutes": 0,
            "min_notice_minutes": 0, "horizon_days": 30,
            "cancel_notice_minutes": 0, "reschedule_notice_minutes": 0,
        })
        day = (datetime.now(timezone.utc) + timedelta(days=3)).date()
        slots = service.availability(student, teacher.id, day, day, "UTC")["slots"]
        assert slots
        assert datetime.fromisoformat(slots[0]["starts_at"]).hour == 4
        assert slots[0]["local_start"].endswith("04:00:00+00:00")
    finally:
        db.close()
        engine.dispose()


def test_availability_skips_nonexistent_wall_times_during_dst_transition():
    engine, db, repo, service, teacher, student, _, _, _ = setup_booking()
    try:
        service.save_settings(teacher, {
            "enabled": True, "time_zone": "America/New_York",
            "weekly_hours": [{"weekday": 6, "start": "01:00", "end": "04:00"}],
            "exceptions": [], "duration_minutes": 60, "buffer_minutes": 0,
            "min_notice_minutes": 0, "horizon_days": 365,
            "cancel_notice_minutes": 0, "reschedule_notice_minutes": 0,
        })
        slots = service.availability(
            student, teacher.id, datetime(2027, 3, 14).date(),
            datetime(2027, 3, 14).date(), "America/New_York",
        )["slots"]
        local_times = [slot["local_start"][11:16] for slot in slots]
        assert local_times == ["01:00", "03:00"]
        assert all(not value.startswith("02:") for value in local_times)
        assert datetime.fromisoformat(slots[0]["ends_at"]) - datetime.fromisoformat(slots[0]["starts_at"]) == timedelta(hours=1)
    finally:
        db.close()
        engine.dispose()


def test_recurring_lesson_and_buffer_are_removed_from_student_availability():
    engine, db, repo, service, teacher, student, _, _, _ = setup_booking()
    try:
        day = (datetime.now(timezone.utc) + timedelta(days=3)).date()
        profile = repo.learner_profile_for_teacher(student.id, teacher.id)
        weekdays = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]
        ScheduleService(repo).create(
            teacher, kind="lesson", profile_id=profile["profile_id"],
            title="Speaking", notes="", local_start=f"{day.isoformat()}T10:00",
            duration_minutes=60, time_zone="UTC",
            recurrence={"frequency": "WEEKLY", "interval": 1,
                        "weekdays": [weekdays[day.weekday()]],
                        "end_type": "count", "count": 2},
        )
        slots = service.availability(student, teacher.id, day, day, "UTC")["slots"]
        assert not any(slot["starts_at"].startswith(day.isoformat()) for slot in slots)
    finally:
        db.close()
        engine.dispose()

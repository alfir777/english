import asyncio
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.admin.dependencies import admin_engine  # noqa: E402
from app.auth.models import UserModel  # noqa: E402
from app.content import seed_lessons  # noqa: E402
from app.core.mail import SmtpResetEmailSender  # noqa: E402
from app.db import Base, SessionLocal, engine  # noqa: E402
from app.learning.models import LessonModel  # noqa: E402
from app.main import app  # noqa: E402
from app.security import hash_password  # noqa: E402
from app.teaching.models import TutorStudentLinkModel  # noqa: E402


def csrf(client: TestClient) -> str:
    return client.get("/api/v1/session").json()["csrf"]


def login(client: TestClient, identifier: str, password: str) -> None:
    response = client.post("/api/v1/login", json={"csrf": csrf(client), "identifier": identifier, "password": password})
    assert response.status_code == 200, response.text


def setup_function():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed_lessons(db)
        db.add(UserModel(email="teacher@example.com", name="Teacher", role="teacher", is_superuser=True, password_hash=hash_password("teacher-password-123")))
        db.commit()


def teardown_function():
    asyncio.run(admin_engine.dispose())
    engine.dispose()
    Path("/tmp/english-jatu-test.db").unlink(missing_ok=True)
    Path("/tmp/english-jatu-test.db-wal").unlink(missing_ok=True)
    Path("/tmp/english-jatu-test.db-shm").unlink(missing_ok=True)


def test_closed_signup_and_parent_child_isolation():
    with TestClient(app) as teacher, TestClient(app) as parent, TestClient(app) as outsider, TestClient(app) as child:
        assert parent.post("/api/v1/register", json={"csrf": csrf(parent), "email": "parent@example.com", "name": "Parent", "password": "parent-password-123", "role": "parent"}).status_code == 403
        login(teacher, "teacher@example.com", "teacher-password-123")
        response = teacher.patch("/api/v1/admin/registration", json={"csrf": csrf(teacher), "open": True})
        assert response.status_code == 200
        response = parent.post("/api/v1/register", json={"csrf": csrf(parent), "email": "parent@example.com", "name": "Parent", "password": "parent-password-123", "role": "parent"})
        assert response.status_code == 200
        response = parent.post("/api/v1/children", json={"csrf": csrf(parent), "name": "Child", "username": "child_one", "password": "child-password-123", "parent_confirmed": True})
        assert response.status_code == 200
        child_id = response.json()["child"]["id"]
        login(child, "child_one", "child-password-123")
        assert parent.get("/api/v1/parent").json()["children"][0]["id"] == child_id
        outsider.post("/api/v1/register", json={"csrf": csrf(outsider), "email": "other@example.com", "name": "Other", "password": "other-password-123", "role": "parent"})
        assert outsider.get("/api/v1/parent").json()["children"] == []
        assert outsider.post("/api/v1/children", json={"csrf": csrf(outsider), "name": "Fake", "username": "fake_child", "password": "some-password-123", "parent_confirmed": False}).status_code == 400
        assert outsider.patch(f"/api/v1/children/{child_id}/password", json={"csrf": csrf(outsider), "password": "new-password-123"}).status_code == 404
        assert parent.patch(f"/api/v1/children/{child_id}/password", json={"csrf": csrf(parent), "password": "new-password-123"}).status_code == 200
        assert child.get("/api/v1/dashboard").status_code == 401
        login(child, "child_one", "new-password-123")


def test_public_teacher_registration_and_sign_in():
    with TestClient(app) as admin, TestClient(app) as tutor, TestClient(app) as returning:
        body = {
            "csrf": csrf(tutor), "email": "tutor@example.com", "name": "Tutor",
            "password": "teacher-password-123", "role": "teacher",
        }
        assert tutor.post("/api/v1/register", json=body).status_code == 403
        login(admin, "teacher@example.com", "teacher-password-123")
        assert admin.patch(
            "/api/v1/admin/registration", json={"csrf": csrf(admin), "open": True}
        ).status_code == 200
        body["csrf"] = csrf(tutor)
        assert tutor.post(
            "/api/v1/register", json={**body, "is_superuser": True}
        ).status_code == 422
        assert tutor.post(
            "/api/v1/register", json={**body, "role": "child"}
        ).status_code == 422
        response = tutor.post("/api/v1/register", json=body)
        assert response.status_code == 200, response.text
        assert response.json()["user"]["role"] == "teacher"
        assert response.json()["user"]["is_superuser"] is False
        assert tutor.get("/api/v1/teacher").json()["learners"] == []
        assert tutor.get("/api/v1/admin/users").status_code == 403
        assert tutor.patch(
            "/api/v1/admin/registration", json={"csrf": csrf(tutor), "open": False}
        ).status_code == 403
        assert tutor.get("/api/v1/parent").status_code == 403
        login(returning, "tutor@example.com", "teacher-password-123")
        assert returning.get("/api/v1/teacher").status_code == 200


def test_lesson_attempt_assignment_and_feedback():
    with SessionLocal() as db:
        lesson = db.scalar(select(LessonModel).where(LessonModel.level == "A1", LessonModel.position == 1))
        lesson_id = lesson.id
        exercise_id = lesson.exercises[0].id
    with TestClient(app) as teacher, TestClient(app) as learner, TestClient(app) as stranger:
        login(teacher, "teacher@example.com", "teacher-password-123")
        assert learner.get(f"/api/v1/lessons/{lesson_id}").status_code == 401
        assert teacher.patch("/api/v1/admin/registration", json={"csrf": csrf(teacher), "open": True}).status_code == 200
        edit = teacher.patch(f"/api/v1/admin/lessons/{lesson_id}", json={"csrf": csrf(teacher), "title": "Hello!", "objective": "Meet", "theory": "Hello", "adult_examples": "Hello, Anna", "child_examples": "Hello, Mia", "homework": "Write a dialogue", "published": True})
        assert edit.status_code == 200, edit.text
        response = learner.post("/api/v1/register", json={"csrf": csrf(learner), "email": "learner@example.com", "name": "Learner", "password": "learner-password-123", "role": "adult"})
        assert response.status_code == 200
        learner_id = response.json()["user"]["id"]
        with SessionLocal() as db:
            teacher_id = db.scalar(select(UserModel.id).where(UserModel.email == "teacher@example.com"))
            db.add(TutorStudentLinkModel(tutor_id=teacher_id, student_id=learner_id, approved_by_user_id=learner_id, status="active"))
            db.commit()
        assert stranger.post("/api/v1/register", json={"csrf": csrf(stranger), "email": "other@example.com", "name": "Other", "password": "other-password-123", "role": "adult"}).status_code == 200
        lesson_data = learner.get(f"/api/v1/lessons/{lesson_id}").json()
        assert lesson_data["exercises"][0]["answer"] is None
        wrong = learner.post(f"/api/v1/exercises/{exercise_id}/attempts", json={"csrf": csrf(learner), "response": "How old are you?"})
        assert wrong.json()["correct"] is False
        answer = learner.post(f"/api/v1/exercises/{exercise_id}/attempts", json={"csrf": csrf(learner), "response": "What's your name?"})
        assert answer.json()["correct"] is True
        assert learner.get("/api/v1/dashboard").json()["progress"][str(lesson_id)]["passed"] == 1
        assigned = teacher.post("/api/v1/teacher/assignments", json={"csrf": csrf(teacher), "learner_id": learner_id, "lesson_id": lesson_id})
        assert assigned.status_code == 200
        assignment_id = learner.get("/api/v1/dashboard").json()["assignments"][0]["id"]
        assert stranger.post(f"/api/v1/assignments/{assignment_id}/homework", json={"csrf": csrf(stranger), "text": "Wrong user"}).status_code == 404
        assert learner.post(f"/api/v1/assignments/{assignment_id}/homework", json={"csrf": csrf(learner), "text": "Hello, I'm Anna."}).status_code == 200
        assert teacher.patch(f"/api/v1/teacher/assignments/{assignment_id}", json={"csrf": csrf(teacher), "feedback": "Good work"}).status_code == 200
        assert learner.get("/api/v1/dashboard").json()["assignments"][0]["feedback"] == "Good work"
        assert learner.post("/api/v1/reports", json={"csrf": csrf(learner), "message": "Exercise wording is unclear"}).status_code == 200
        assert teacher.get("/api/v1/teacher").json()["reports"][0]["message"] == "Exercise wording is unclear"


def test_password_recovery_revokes_old_session(monkeypatch):
    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("SMTP_FROM", "English JaTu <noreply@example.com>")
    monkeypatch.setenv("PUBLIC_BASE_URL", "https://english.example.com")
    from app.core.config import get_settings
    get_settings.cache_clear()
    sent = []
    monkeypatch.setattr(SmtpResetEmailSender, "send_reset", lambda self, email, token, language: sent.append((email, token, language)))
    with TestClient(app) as client:
        login(client, "teacher@example.com", "teacher-password-123")
        response = client.post("/api/v1/password-reset/request", json={"csrf": csrf(client), "email": "teacher@example.com"})
        assert response.status_code == 200
        assert len(sent) == 1
        response = client.post("/api/v1/password-reset/confirm", json={"csrf": csrf(client), "token": sent[0][1], "password": "teacher-new-password-123"})
        assert response.status_code == 200, response.text
        assert client.get("/api/v1/teacher").status_code == 401
        assert client.post("/api/v1/login", json={"csrf": csrf(client), "identifier": "teacher@example.com", "password": "teacher-password-123"}).status_code == 401
        login(client, "teacher@example.com", "teacher-new-password-123")


def test_tutor_isolation_and_revocation():
    with SessionLocal() as db:
        tutor = UserModel(
            email="tutor@example.com", name="Tutor", role="teacher",
            password_hash=hash_password("tutor-password-123"),
        )
        own = UserModel(
            email="own@example.com", name="Own", role="adult",
            password_hash=hash_password("own-password-123"),
        )
        other = UserModel(
            email="other@example.com", name="Other", role="adult",
            password_hash=hash_password("other-password-123"),
        )
        db.add_all([tutor, own, other])
        db.flush()
        link = TutorStudentLinkModel(
            tutor_id=tutor.id, student_id=own.id,
            approved_by_user_id=own.id, status="active",
        )
        db.add(link)
        lesson = db.scalar(select(LessonModel).where(LessonModel.level == "A1", LessonModel.position == 1))
        lesson.published = True
        db.commit()
        tutor_id, own_id, other_id, link_id, lesson_id = tutor.id, own.id, other.id, link.id, lesson.id

    with TestClient(app) as tutor_client, TestClient(app) as admin_client, TestClient(app) as own_client, TestClient(app) as other_client:
        login(tutor_client, "tutor@example.com", "tutor-password-123")
        login(admin_client, "teacher@example.com", "teacher-password-123")
        login(own_client, "own@example.com", "own-password-123")
        login(other_client, "other@example.com", "other-password-123")

        own_client.post("/api/v1/reports", json={"csrf": csrf(own_client), "message": "Own learner report", "recipient_tutor_id": tutor_id})
        other_client.post("/api/v1/reports", json={"csrf": csrf(other_client), "message": "Other learner report"})
        assert other_client.post("/api/v1/reports", json={"csrf": csrf(other_client), "message": "Private report", "recipient_tutor_id": tutor_id}).status_code == 404
        dashboard = tutor_client.get("/api/v1/teacher").json()
        assert [item["id"] for item in dashboard["learners"]] == [own_id]
        assert [item["message"] for item in dashboard["reports"]] == ["Own learner report"]
        assert dashboard["registrations"] is None
        assert dashboard["signup_open"] is None

        assert tutor_client.patch("/api/v1/admin/registration", json={"csrf": csrf(tutor_client), "open": True}).status_code == 403
        lesson_fields = {"title": "Changed", "objective": "Changed", "theory": "Changed", "adult_examples": "Changed", "child_examples": "Changed", "published": True}
        assert tutor_client.patch(f"/api/v1/admin/lessons/{lesson_id}", json={"csrf": csrf(tutor_client), **lesson_fields}).status_code == 403
        assert admin_client.patch(f"/api/v1/admin/lessons/{lesson_id}", json={"csrf": csrf(admin_client), **lesson_fields}).status_code == 200
        assert tutor_client.post("/api/v1/teacher/assignments", json={"csrf": csrf(tutor_client), "learner_id": other_id, "lesson_id": lesson_id}).status_code == 404
        assert tutor_client.post("/api/v1/teacher/assignments", json={"csrf": csrf(tutor_client), "learner_id": own_id, "lesson_id": lesson_id}).status_code == 200
        assignment_id = own_client.get("/api/v1/dashboard").json()["assignments"][0]["id"]
        assert admin_client.patch(f"/api/v1/teacher/assignments/{assignment_id}", json={"csrf": csrf(admin_client), "feedback": "No"}).status_code == 404
        assert tutor_client.patch(f"/api/v1/teacher/assignments/{assignment_id}", json={"csrf": csrf(tutor_client), "feedback": "Good"}).status_code == 200

        with SessionLocal() as db:
            db.get(TutorStudentLinkModel, link_id).status = "revoked"
            db.commit()
        dashboard = tutor_client.get("/api/v1/teacher").json()
        assert dashboard["learners"] == []
        assert dashboard["assignments"] == []
        assert dashboard["reports"] == []
        assert tutor_client.post("/api/v1/teacher/assignments", json={"csrf": csrf(tutor_client), "learner_id": own_id, "lesson_id": lesson_id}).status_code == 404
        assert tutor_client.patch(f"/api/v1/teacher/assignments/{assignment_id}", json={"csrf": csrf(tutor_client), "feedback": "Again"}).status_code == 404
        assert own_client.get("/api/v1/dashboard").json()["assignments"][0]["feedback"] == "Good"


def test_admin_api_denies_tutors_and_revokes_blocked_sessions():
    with SessionLocal() as db:
        db.add(UserModel(
            email="tutor@example.com", name="Tutor", role="teacher",
            password_hash=hash_password("tutor-password-123"),
        ))
        db.commit()
    with TestClient(app) as admin, TestClient(app) as tutor, TestClient(app) as new_user:
        login(admin, "teacher@example.com", "teacher-password-123")
        login(tutor, "tutor@example.com", "tutor-password-123")
        assert new_user.get("/api/v1/admin/users").status_code == 401
        for path in (
            "/api/v1/admin/overview", "/api/v1/admin/users",
            "/api/v1/admin/lessons", "/api/v1/admin/audit",
            "/api/v1/admin/reports",
        ):
            assert tutor.get(path).status_code == 403
        assert admin.get("/api/v1/admin/overview").status_code == 200
        assert admin.get("/api/v1/admin/reports").status_code == 200
        assert tutor.post("/api/v1/admin/users", json={
            "csrf": csrf(tutor), "email": "evil@example.com", "name": "Evil",
            "role": "teacher", "password": "evil-password-123",
        }).status_code == 403
        assert admin.post("/api/v1/admin/users", json={
            "csrf": csrf(admin), "email": "evil@example.com", "name": "Evil",
            "role": "teacher", "password": "evil-password-123", "is_superuser": True,
        }).status_code == 422
        created = admin.post("/api/v1/admin/users", json={
            "csrf": csrf(admin), "email": "student@example.com", "name": "Student",
            "role": "adult", "password": "student-password-123",
        })
        assert created.status_code == 200, created.text
        assert created.json()["is_superuser"] is False
        assert "password_hash" not in created.json()
        login(new_user, "student@example.com", "student-password-123")
        user_id = created.json()["id"]
        blocked = admin.patch(f"/api/v1/admin/users/{user_id}", json={
            "csrf": csrf(admin), "is_blocked": True,
        })
        assert blocked.status_code == 200, blocked.text
        assert new_user.get("/api/v1/dashboard").status_code == 401
        assert new_user.post("/api/v1/login", json={
            "csrf": csrf(new_user), "identifier": "student@example.com",
            "password": "student-password-123",
        }).status_code == 401
        assert any(item["action"] == "user.updated" for item in admin.get("/api/v1/admin/audit").json())


def test_student_card_invitation_api_requires_confirmation_and_isolates_tutors():
    with SessionLocal() as db:
        tutor = UserModel(
            email="tutor@example.com", name="Tutor", role="teacher",
            password_hash=hash_password("tutor-password-123"),
        )
        other = UserModel(
            email="other-tutor@example.com", name="Other", role="teacher",
            password_hash=hash_password("other-password-123"),
        )
        parent = UserModel(
            email="parent@example.com", name="Parent", role="parent",
            password_hash=hash_password("parent-password-123"),
        )
        db.add_all([tutor, other, parent])
        db.flush()
        child = UserModel(
            username="test_child", name="Child", role="child", parent_id=parent.id,
            password_hash=hash_password("child-password-123"),
        )
        db.add(child)
        db.commit()
        child_id = child.id

    with TestClient(app) as teacher, TestClient(app) as stranger, TestClient(app) as family:
        login(teacher, "tutor@example.com", "tutor-password-123")
        login(stranger, "other-tutor@example.com", "other-password-123")
        login(family, "parent@example.com", "parent-password-123")
        created = teacher.post("/api/v1/teacher/students", json={
            "csrf": csrf(teacher), "name": "Child's private card",
            "level": "A2", "notes": "Needs speaking practice",
        })
        assert created.status_code == 200, created.text
        profile_id = created.json()["student"]["id"]
        assert created.json()["student"]["account_id"] is None
        assert stranger.get(f"/api/v1/teacher/students/{profile_id}").status_code == 404
        assert stranger.get("/api/v1/teacher/students").json()["students"] == []
        assert family.get(f"/api/v1/teacher/students/{profile_id}").status_code == 403

        invited = teacher.post(
            f"/api/v1/teacher/students/{profile_id}/invitations",
            json={"csrf": csrf(teacher)},
        )
        assert invited.status_code == 200, invited.text
        token = invited.json()["invitation"]["token"]
        assert family.get(f"/api/v1/invitations/{token}").json()["status"] == "pending"
        assert teacher.post(
            f"/api/v1/teacher/students/{profile_id}/invitations",
            json={"csrf": csrf(teacher)},
        ).status_code == 400
        reissued = teacher.post(
            f"/api/v1/teacher/students/{profile_id}/invitations/reissue",
            json={"csrf": csrf(teacher)},
        )
        assert reissued.status_code == 200, reissued.text
        assert family.get(f"/api/v1/invitations/{token}").json()["status"] == "revoked"
        token = reissued.json()["invitation"]["token"]
        assert teacher.get(f"/api/v1/teacher/students/{profile_id}").json()["status"] == "invited"
        confirmed = family.post(f"/api/v1/invitations/{token}/accept", json={
            "csrf": csrf(family), "child_id": child_id,
        })
        assert confirmed.status_code == 200, confirmed.text
        assert confirmed.json()["profile_id"] == profile_id
        assert family.get(f"/api/v1/invitations/{token}").json()["status"] == "accepted"
        assert family.post(f"/api/v1/invitations/{token}/accept", json={
            "csrf": csrf(family), "child_id": child_id,
        }).status_code == 404
        detail = teacher.get(f"/api/v1/teacher/students/{profile_id}").json()
        assert detail["status"] == "connected"
        assert detail["account_id"] == child_id
        assert detail["name"] == "Child's private card"
        assert family.get("/api/v1/connections").json()["connections"][0]["profile_id"] == profile_id
        assert family.post(f"/api/v1/connections/{profile_id}/revoke", json={
            "csrf": csrf(family),
        }).status_code == 200
        assert teacher.get(f"/api/v1/teacher/students/{profile_id}").json()["status"] == "disconnected"


def test_email_free_provisioning_activation_and_invited_registration():
    with TestClient(app) as teacher, TestClient(app) as student, TestClient(app) as invited:
        login(teacher, "teacher@example.com", "teacher-password-123")
        created = teacher.post("/api/v1/teacher/students", json={
            "csrf": csrf(teacher), "name": "Private student", "level": "A1", "notes": "First meeting",
        })
        profile_id = created.json()["student"]["id"]
        issued = teacher.post(f"/api/v1/teacher/students/{profile_id}/provision", json={
            "csrf": csrf(teacher), "username": "private_student",
        })
        assert issued.status_code == 200, issued.text
        temporary = issued.json()["temporary_password"]
        assert teacher.get(f"/api/v1/teacher/students/{profile_id}").json()["status"] == "pending_activation"
        login(student, "private_student", temporary)
        assert student.get("/api/v1/session").json()["user"]["must_change_password"]
        assert student.get("/api/v1/dashboard").status_code == 403
        assert student.get("/api/v1/account/activation").json()["profile_id"] == profile_id
        activated = student.post("/api/v1/account/activate", json={
            "csrf": csrf(student), "password": "new-student-password-123",
            "confirm_connection": True,
        })
        assert activated.status_code == 200, activated.text
        assert len(activated.json()["recovery_codes"]) == 8
        assert student.get("/api/v1/dashboard").status_code == 200
        assert teacher.get(f"/api/v1/teacher/students/{profile_id}").json()["status"] == "connected"
        assert teacher.post(f"/api/v1/teacher/students/{profile_id}/temporary-password", json={
            "csrf": csrf(teacher),
        }).status_code == 403

        code = activated.json()["recovery_codes"][0]
        recovered = invited.post("/api/v1/password-reset/code", json={
            "csrf": csrf(invited), "username": "private_student", "code": code,
            "password": "recovered-student-password-123",
        })
        assert recovered.status_code == 200, recovered.text
        assert invited.post("/api/v1/password-reset/code", json={
            "csrf": csrf(invited), "username": "private_student", "code": code,
            "password": "another-student-password-123",
        }).status_code == 400

        second = teacher.post("/api/v1/teacher/students", json={
            "csrf": csrf(teacher), "name": "Self registering", "level": "A2", "notes": "Keep this card",
        }).json()["student"]["id"]
        token = teacher.post(f"/api/v1/teacher/students/{second}/invitations", json={
            "csrf": csrf(teacher),
        }).json()["invitation"]["token"]
        registered = invited.post(f"/api/v1/invitations/{token}/register", json={
            "csrf": csrf(invited), "name": "New learner", "username": "new_learner",
            "password": "learner-password-123", "email": None,
            "confirm_connection": True,
        })
        assert registered.status_code == 200, registered.text
        assert registered.json()["profile_id"] == second
        assert registered.json()["user"]["username"] == "new_learner"
        assert registered.json()["recovery_codes"]
        assert teacher.get(f"/api/v1/teacher/students/{second}").json()["status"] == "connected"
        assert invited.post(f"/api/v1/invitations/{token}/register", json={
            "csrf": csrf(invited), "name": "Duplicate", "username": "another_learner",
            "password": "learner-password-123", "email": None,
            "confirm_connection": True,
        }).status_code == 404

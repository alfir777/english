import io
import json
from pathlib import Path
from tempfile import SpooledTemporaryFile
from zipfile import ZipFile

import pytest
from fastapi import Depends, UploadFile
from fastapi.testclient import TestClient
from PIL import Image
from pypdf import PdfWriter
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.auth.models import UserModel
from app.auth.repositories import user_value
from app.core.config import Settings
from app.core.database import Base
from app.core.errors import Forbidden, InvalidInput, NotFound, Unavailable
from app.core.security import hasher
from app.dependencies import get_repo
from app.files.api import get_files
from app.files.inspection import inspect_upload
from app.files.service import FileService
from app.files.storage import ObjectStorage
from app.learning.content_schema import content_json_schema, validate_content_blocks
from app.learning.library import LibraryService
from app.learning.use_cases import LearningService
from app.main import app
from app.repositories import SqlAlchemyRepository
from app.teaching.models import AssignmentModel
from app.teaching.use_cases import create_teacher

_png_buffer = io.BytesIO()
Image.new("RGB", (1, 1), (255, 255, 255)).save(_png_buffer, format="PNG")
PNG = _png_buffer.getvalue()


def test_format_inspection_checks_content_and_extracts_pdf_pages():
    writer = PdfWriter()
    writer.add_blank_page(width=72, height=72)
    pdf = io.BytesIO()
    writer.write(pdf)
    source, fields = inspect_upload(upload("sheet.pdf", pdf.getvalue()))
    source.close()
    assert fields["details"] == {"pages": 1}
    with pytest.raises(InvalidInput):
        inspect_upload(upload("fake.pdf", b"%PDF-1.7\n%%EOF"))
    with pytest.raises(InvalidInput):
        inspect_upload(upload("fake.wav", b"RIFF0000WAVE"))
    document = io.BytesIO()
    with ZipFile(document, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("word/document.xml", "<document/>")
    source, fields = inspect_upload(upload("sheet.docx", document.getvalue()))
    source.close()
    assert fields["mime_type"].endswith("wordprocessingml.document")
    with pytest.raises(InvalidInput):
        inspect_upload(upload("sheet.xlsx", document.getvalue()))


def upload(name, data):
    source = SpooledTemporaryFile()
    source.write(data)
    source.seek(0)
    return UploadFile(filename=name, file=source)


class Storage:
    expiration = 300

    def __init__(self):
        self.objects = {}
        self.fail = False

    def put(self, key, source, mime_type):
        if self.fail:
            raise OSError("S3 offline")
        self.objects[key] = source.read()

    def delete(self, key):
        if self.fail:
            raise OSError("S3 offline")
        self.objects.pop(key, None)

    def url(self, key, name, *, download=False):
        if self.fail:
            raise OSError("S3 offline")
        return f"https://storage.example/{key}?download={download}"


def test_s3_adapter_uses_private_objects_and_short_lived_links():
    class Client:
        def __init__(self):
            self.calls = []

        def upload_fileobj(self, source, bucket, key, ExtraArgs):
            self.calls.append(("put", bucket, key, ExtraArgs, source.read()))

        def generate_presigned_url(self, method, Params, ExpiresIn):
            self.calls.append(("link", method, Params, ExpiresIn))
            return "https://storage.example/signed"

        def delete_object(self, **kwargs):
            self.calls.append(("delete", kwargs))

    client = Client()
    storage = ObjectStorage(Settings(s3_bucket_name="private", s3_presigned_url_expiration=120), client)
    storage.put("learning/test", io.BytesIO(b"data"), "application/pdf")
    assert client.calls[0] == ("put", "private", "learning/test", {"ContentType": "application/pdf"}, b"data")
    storage.url("learning/test", "worksheet.pdf", download=True)
    assert client.calls[1][2]["ResponseContentDisposition"].startswith("attachment;")
    assert client.calls[1][3] == 120
    storage.delete("learning/test")
    assert client.calls[2] == ("delete", {"Bucket": "private", "Key": "learning/test"})


def test_v2_schema_accepts_relative_import_files_only():
    assert content_json_schema()["properties"]["content_schema_version"] == {"const": 2}
    example = json.loads((Path(__file__).parents[1] / "docs/learning-material-v2.example.json").read_text(encoding="utf-8"))
    assert len(validate_content_blocks(example["content_blocks"])) == 5
    assert validate_content_blocks([{"type": "worksheet", "import_path": "worksheets/unit-1.pdf"}])[0]["import_path"] == "worksheets/unit-1.pdf"
    with pytest.raises(ValueError):
        validate_content_blocks([{"type": "worksheet", "import_path": "../private.pdf"}])
    with pytest.raises(ValueError):
        validate_content_blocks([{"type": "worksheet", "import_path": "/private.pdf"}])


def test_file_http_upload_csrf_and_authorized_links():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        repo = SqlAlchemyRepository(db)
        create_teacher(repo, hasher, "admin@http.test", "Admin", "admin-password-123", is_superuser=True)
        db.add(UserModel(email="learner@http.test", name="Learner", role="adult", password_hash=hasher.hash("learner-password-123"), level="A1", is_superuser=False, is_blocked=False, auth_version=0, must_change_password=False))
        db.commit()
    storage = Storage()

    def override_repo():
        with Session(engine, expire_on_commit=False) as db:
            yield SqlAlchemyRepository(db)

    def override_files(repo=Depends(get_repo)):
        return FileService(repo, storage)

    app.dependency_overrides[get_repo] = override_repo
    app.dependency_overrides[get_files] = override_files
    try:
        with TestClient(app) as teacher, TestClient(app) as learner:
            token = teacher.get("/api/v1/session").json()["csrf"]
            assert teacher.post("/api/v1/login", json={"csrf": token, "identifier": "admin@http.test", "password": "admin-password-123"}).status_code == 200
            token = teacher.get("/api/v1/session").json()["csrf"]
            assert teacher.post("/api/v1/files", data={"csrf": "wrong"}, files={"file": ("picture.png", PNG, "image/png")}).status_code == 403
            upload_response = teacher.post("/api/v1/files", data={"csrf": token}, files={"file": ("picture.png", PNG, "image/png")})
            assert upload_response.status_code == 200, upload_response.text
            file_id = upload_response.json()["id"]
            assert teacher.get(f"/api/v1/files/{file_id}/link").status_code == 200
            learner_token = learner.get("/api/v1/session").json()["csrf"]
            assert learner.post("/api/v1/login", json={"csrf": learner_token, "identifier": "learner@http.test", "password": "learner-password-123"}).status_code == 200
            learner_token = learner.get("/api/v1/session").json()["csrf"]
            assert learner.get(f"/api/v1/files/{file_id}/link").status_code == 404
            assert learner.post("/api/v1/files", data={"csrf": learner_token}, files={"file": ("picture.png", PNG, "image/png")}).status_code == 403
    finally:
        app.dependency_overrides.pop(get_repo, None)
        app.dependency_overrides.pop(get_files, None)
        engine.dispose()


def test_file_upload_references_and_access():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            repo = SqlAlchemyRepository(db)
            admin = create_teacher(repo, hasher, "admin@files.test", "Admin", "admin-password-123", is_superuser=True)
            owner = create_teacher(repo, hasher, "owner@files.test", "Owner", "owner-password-123")
            other = create_teacher(repo, hasher, "other@files.test", "Other", "other-password-123")
            student_model = UserModel(email="student@files.test", name="Student", role="adult", password_hash="test", level="A1", is_superuser=False, is_blocked=False, auth_version=0, must_change_password=False)
            parent_model = UserModel(email="parent@files.test", name="Parent", role="parent", password_hash="test", level="A1", is_superuser=False, is_blocked=False, auth_version=0, must_change_password=False)
            db.add_all([student_model, parent_model])
            db.commit()
            student = user_value(student_model)
            parent = user_value(parent_model)
            storage = Storage()
            files = FileService(repo, storage)
            uploaded = files.upload(owner, upload("picture.png", PNG))
            assert uploaded["size"] == len(PNG)
            assert uploaded["details"] == {"width": 1, "height": 1}
            assert uploaded["sha256"]
            assert len(storage.objects) == 1
            assert files.link(owner, uploaded["id"])["url"].startswith("https://storage.example/")
            with pytest.raises(NotFound):
                files.link(other, uploaded["id"])
            with pytest.raises(NotFound):
                files.link(student, uploaded["id"])
            with pytest.raises(InvalidInput):
                files.upload(owner, upload("fake.png", b"not a PNG"))
            with pytest.raises(InvalidInput):
                files.upload(owner, upload("fake.exe", PNG))
            storage.fail = True
            with pytest.raises(Unavailable):
                files.upload(owner, upload("offline.png", PNG))
            assert len(files.list(owner)) == 1
            storage.fail = False
            library = LibraryService(repo)
            with pytest.raises(InvalidInput):
                library.create(other, {"level": "A1", "category": "reading", "topic": "T", "title": "T", "content_blocks": [{"type": "image", "file_id": uploaded["id"]}]})
            material = library.create(owner, {"level": "A1", "category": "reading", "topic": "T", "title": "T", "content_blocks": [{"type": "image", "file_id": uploaded["id"], "title": "Picture", "alt": "A picture"}]})
            library.update(owner, material["id"], {"published": True})
            with pytest.raises(Forbidden):
                files.delete(owner, uploaded["id"])
            with pytest.raises(NotFound):
                files.link(student, uploaded["id"])
            assert files.link(owner, uploaded["id"], download=True)["url"].endswith("download=True")
            library.update(owner, material["id"], {"content_blocks": [{"type": "explanation", "heading": "H", "text": "T"}]})
            storage.fail = True
            with pytest.raises(Unavailable):
                files.delete(owner, uploaded["id"])
            assert not files.list(owner)
            with pytest.raises(NotFound):
                files.link(owner, uploaded["id"])
            storage.fail = False
            files.delete(owner, uploaded["id"])
            assert not storage.objects
            assert not files.list(owner)
            system_file = files.upload(admin, upload("system.png", PNG))
            system = library.create(admin, {"level": "A1", "category": "reading", "topic": "T", "title": "System", "content_blocks": [{"type": "image", "file_id": system_file["id"], "title": "Picture", "alt": "A picture"}]})
            library.update(admin, system["id"], {"published": True})
            assert files.link(student, system_file["id"])["url"]
            assert files.link(other, system_file["id"])["url"]
            assert any(item["id"] == system_file["id"] for item in files.list(other))
            with pytest.raises(NotFound):
                files.link(parent, system_file["id"])
            child_model = UserModel(name="Child", role="child", username="child_files", password_hash="test", parent_id=parent.id, level="A1", is_superuser=False, is_blocked=False, auth_version=0, must_change_password=False)
            db.add(child_model)
            db.commit()
            assert files.link(parent, system_file["id"])["url"]
            copy = library.copy_system(owner, system["id"])
            assert copy["id"] != system["id"]
            with pytest.raises(Forbidden):
                files.delete(admin, system_file["id"])
            private_file = files.upload(owner, upload("private.png", PNG))
            private = library.create(owner, {"level": "A1", "category": "reading", "topic": "Private", "title": "Private", "content_blocks": [{"type": "image", "file_id": private_file["id"], "title": "Private", "alt": "Private picture"}]})
            library.update(owner, private["id"], {"published": True})
            with pytest.raises(NotFound):
                files.link(parent, private_file["id"])
            db.add(AssignmentModel(learner_id=child_model.id, teacher_id=owner.id, lesson_id=private["id"]))
            db.commit()
            assert files.link(parent, private_file["id"])["url"]
            assert files.link(user_value(child_model), private_file["id"])["url"]
            with pytest.raises(NotFound):
                files.link(other, private_file["id"])
    finally:
        engine.dispose()


def test_delayed_transcript_is_not_in_learner_response():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            repo = SqlAlchemyRepository(db)
            admin = create_teacher(repo, hasher, "admin@transcript.test", "Admin", "admin-password-123", is_superuser=True)
            learner_model = UserModel(email="learner@transcript.test", name="Learner", role="adult", password_hash="test", level="A1", is_superuser=False, is_blocked=False, auth_version=0, must_change_password=False)
            db.add(learner_model)
            db.commit()
            learner = user_value(learner_model)
            file = repo.add_file({"id": "3e7fbe2d-1e3c-4704-bbe8-f88ff6443ba2", "name": "lesson.mp3", "object_key": "learning/audio", "mime_type": "audio/mpeg", "size": 100, "owner_id": admin.id, "is_system": True, "sha256": "0" * 64, "details": {"duration_seconds": 3}})
            repo.commit()
            library = LibraryService(repo)
            material = library.create(admin, {"level": "A1", "category": "listening", "topic": "Travel", "title": "Listening", "content_blocks": [
                {"type": "audio", "file_id": file.id, "title": "Listening", "transcript": "secret", "transcript_visibility": "after_completion", "teacher_notes": "answer"},
                {"type": "choice", "prompt": "Choose", "options": ["yes", "no"], "answer": "yes"},
            ]})
            library.update(admin, material["id"], {"published": True})
            before = LearningService(repo).lesson(learner, material["id"])
            assert "transcript" not in before["content_blocks"][0]
            assert "teacher_notes" not in before["content_blocks"][0]
            assert "answer" not in before["content_blocks"][1]
            assert library.material(admin, material["id"])["content_blocks"][0]["teacher_notes"] == "answer"
            LearningService(repo).submit_attempt(learner, before["content_blocks"][1]["exercise_id"], "no")
            after = LearningService(repo).lesson(learner, material["id"])
            assert after["content_blocks"][0]["transcript"] == "secret"
            assert library.material(learner, material["id"])["content_blocks"][0]["transcript"] == "secret"
    finally:
        engine.dispose()

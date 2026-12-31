import io
import json
from zipfile import ZIP_DEFLATED, ZipFile

import pytest
from fastapi import UploadFile
from PIL import Image
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.core.errors import InvalidInput, Unavailable
from app.core.security import hasher
from app.files.models import MaterialFileModel, StoredFileModel
from app.learning.models import LessonModel
from app.learning.zip_import import ZipMaterialImportService
from app.repositories import SqlAlchemyRepository
from app.teaching.use_cases import create_teacher


class Storage:
    def __init__(self):
        self.objects = {}
        self.fail = False

    def put(self, key, source, mime_type):
        if self.fail:
            raise OSError("S3 unavailable")
        self.objects[key] = source.read()

    def delete(self, key):
        self.objects.pop(key, None)


@pytest.fixture
def context():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        repo = SqlAlchemyRepository(session)
        admin = create_teacher(repo, hasher, "admin@zip.test", "Admin", "admin-password-123", is_superuser=True)
        storage = Storage()
        yield ZipMaterialImportService(repo, storage), repo, admin, storage
    engine.dispose()


def png(color="white"):
    stream = io.BytesIO()
    Image.new("RGB", (1, 1), color).save(stream, format="PNG")
    return stream.getvalue()


def material(uid, path="images/picture.png"):
    return {"content_schema_version": 2, "material_uid": uid, "level": "A1", "category": "reading",
            "topic": "Pictures", "title": uid, "content_blocks": [{"type": "image", "import_path": path, "alt": "A picture"}]}


def package(materials=None, entries=None):
    stream = io.BytesIO()
    with ZipFile(stream, "w") as archive:
        archive.writestr("materials.json", json.dumps({"materials": materials or [material("one")]}))
        for name, data in (entries if entries is not None else {"images/picture.png": png()}).items():
            archive.writestr(name, data)
    stream.seek(0)
    return UploadFile(filename="materials.zip", file=stream)


def count(repo, model):
    return repo.db.scalar(select(func.count()).select_from(model))


def test_preview_import_shared_media_and_repeat(context):
    service, repo, admin, storage = context
    upload = package([material("one"), material("two")])
    preview = service.preview(admin, upload)
    assert preview["counts"]["new"] == 2
    assert preview["media"]["count"] == 1
    assert preview["media"]["total_size"] == len(png())
    assert count(repo, StoredFileModel) == 0
    assert not storage.objects
    result = service.import_package(admin, upload)
    assert len(result["created_ids"]) == 2
    assert count(repo, StoredFileModel) == 1
    assert count(repo, MaterialFileModel) == 2
    assert len(storage.objects) == 1
    assert all(not repo.library_material(admin, item).published for item in result["created_ids"])
    blocks = [repo.library_material(admin, item).content_blocks[0] for item in result["created_ids"]]
    assert blocks[0]["file_id"] == blocks[1]["file_id"]
    assert all(not block.get("import_path") for block in blocks)
    assert service.preview(admin, upload)["media"]["reused"] == 1
    assert service.import_package(admin, upload)["skipped"] == 2
    assert len(storage.objects) == 1


def test_identical_media_under_two_paths_uploads_once(context):
    service, repo, admin, storage = context
    upload = package([material("one"), material("two", "images/copy.png")],
                     {"images/picture.png": png(), "images/copy.png": png()})
    assert service.preview(admin, upload)["media"]["duplicates"] == 1
    service.import_package(admin, upload)
    assert count(repo, StoredFileModel) == 1
    assert len(storage.objects) == 1


def test_missing_unsupported_unused_and_bad_paths(context):
    service, repo, admin, _ = context
    upload = package(entries={"images/other.png": png(), "notes.txt": b"hello"})
    preview = service.preview(admin, upload)
    assert preview["counts"]["error"] == 1
    assert preview["media"]["missing"] == ["images/picture.png"]
    assert "notes.txt" in preview["media"]["unsupported"]
    assert "images/other.png" in preview["media"]["unused"]
    with pytest.raises(InvalidInput):
        service.import_package(admin, upload)
    assert count(repo, LessonModel) == 0
    unused_unsupported = package(entries={"images/picture.png": png(), "notes.txt": b"hello"})
    assert service.preview(admin, unused_unsupported)["archive_errors"]
    with pytest.raises(InvalidInput):
        service.import_package(admin, unused_unsupported)
    for path in ("../secret.png", "/root.png", "images/../secret.png", "images\\bad.png"):
        with pytest.raises(InvalidInput):
            service.preview(admin, package(entries={path: png()}))


def test_corrupt_and_wrong_media_content(context):
    service, _, admin, _ = context
    with pytest.raises(InvalidInput):
        service.preview(admin, UploadFile(filename="bad.zip", file=io.BytesIO(b"broken")))
    preview = service.preview(admin, package(entries={"images/picture.png": b"fake png"}))
    assert preview["counts"]["error"] == 1
    assert preview["media"]["unsupported"] == ["images/picture.png"]


def test_archive_limits_and_duplicate_paths(context):
    service, _, admin, _ = context
    stream = io.BytesIO()
    with ZipFile(stream, "w", compression=ZIP_DEFLATED) as archive:
        archive.writestr("materials.json", json.dumps(material("one")))
        archive.writestr("large.txt", b"x" * 100_000)
    with pytest.raises(InvalidInput) as failure:
        service.preview(admin, UploadFile(filename="bomb.zip", file=io.BytesIO(stream.getvalue())))
    assert failure.value.errors[0]["type"] == "archive_limits_exceeded"
    stream = io.BytesIO()
    with ZipFile(stream, "w") as archive:
        archive.writestr("materials.json", json.dumps(material("one")))
        archive.writestr("images/picture.png", png())
        with pytest.warns(UserWarning, match="Duplicate name"):
            archive.writestr("images/picture.png", png())
    with pytest.raises(InvalidInput) as failure:
        service.preview(admin, UploadFile(filename="duplicate.zip", file=io.BytesIO(stream.getvalue())))
    assert failure.value.errors[0]["type"] == "duplicate_archive_path"


def test_s3_failure_and_database_rollback(context, monkeypatch):
    service, repo, admin, storage = context
    upload = package([material("one"), material("two")])
    storage.fail = True
    with pytest.raises(Unavailable):
        service.import_package(admin, upload)
    assert count(repo, StoredFileModel) == 0
    storage.fail = False
    original = repo.replace_block_exercises
    calls = 0

    def fail_later(material_id, blocks):
        nonlocal calls
        calls += 1
        if calls == 2:
            raise RuntimeError("database failure")
        return original(material_id, blocks)

    monkeypatch.setattr(repo, "replace_block_exercises", fail_later)
    with pytest.raises(RuntimeError):
        service.import_package(admin, upload)
    assert count(repo, LessonModel) == 0
    assert count(repo, StoredFileModel) == 0
    assert not storage.objects


def test_overwrite_preserves_shared_file(context):
    service, repo, admin, storage = context
    original = package([material("one"), material("two")])
    service.import_package(admin, original)
    replacement = package([material("one", "images/new.png")], {"images/new.png": png("black")})
    with pytest.raises(InvalidInput):
        service.import_package(admin, replacement)
    service.import_package(admin, replacement, overwrite_conflicts=True)
    assert count(repo, StoredFileModel) == 2
    assert count(repo, MaterialFileModel) == 2
    assert len(storage.objects) == 2


def test_failed_import_keeps_reused_object(context, monkeypatch):
    service, repo, admin, storage = context
    service.import_package(admin, package([material("original")]))
    original_key = next(iter(storage.objects))
    upload = package([material("second"), material("third", "images/new.png")],
                     {"images/picture.png": png(), "images/new.png": png("black")})
    original = repo.replace_block_exercises
    calls = 0

    def fail_second(material_id, blocks):
        nonlocal calls
        calls += 1
        if calls == 2:
            raise RuntimeError("database failure")
        return original(material_id, blocks)

    monkeypatch.setattr(repo, "replace_block_exercises", fail_second)
    with pytest.raises(RuntimeError):
        service.import_package(admin, upload)
    assert list(storage.objects) == [original_key]
    assert count(repo, StoredFileModel) == 1
    assert count(repo, LessonModel) == 1

import io
import json
from pathlib import Path
from zipfile import ZipFile

import pytest
from fastapi import UploadFile
from PIL import Image
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.core.errors import Forbidden, InvalidInput
from app.core.security import hasher
from app.learning.import_history import list_operations, save_operation
from app.learning.material_export import MaterialExportService
from app.learning.material_import import MaterialImportService
from app.learning.models import LessonModel
from app.learning.zip_import import ZipMaterialImportService
from app.repositories import SqlAlchemyRepository
from app.teaching.use_cases import create_teacher


class Storage:
    def __init__(self):
        self.objects = {}

    def put(self, key, source, mime_type):
        self.objects[key] = source.read()

    def delete(self, key):
        self.objects.pop(key, None)

    def download(self, key, destination):
        destination.write(self.objects[key])


@pytest.fixture
def context():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        repo = SqlAlchemyRepository(session)
        admin = create_teacher(repo, hasher, "admin@export.test", "Admin", "admin-password-123", is_superuser=True)
        teacher = create_teacher(repo, hasher, "teacher@export.test", "Teacher", "teacher-password-123")
        storage = Storage()
        yield repo, admin, teacher, storage
    engine.dispose()


def material(uid, blocks=None):
    return {"content_schema_version": 2, "material_uid": uid, "level": "A1", "category": "reading",
            "topic": "Demo", "title": uid,
            "content_blocks": blocks or [{"type": "reading", "title": "Read", "text": "Hello"}]}


def png():
    stream = io.BytesIO()
    Image.new("RGB", (1, 1), "white").save(stream, format="PNG")
    return stream.getvalue()


def test_json_export_reimports_and_keeps_stable_uids(context):
    repo, admin, teacher, storage = context
    importer = MaterialImportService(repo)
    ids = importer.import_materials(admin, {"materials": [material("one"), material("two")]})["created_ids"]
    exporter = MaterialExportService(repo, storage)
    manifest, media = exporter._prepare(admin, ids, "json")
    assert not media
    exported = json.loads(manifest)
    assert [item["material_uid"] for item in exported["materials"]] == ["one", "two"]
    assert "id" not in exported["materials"][0]
    assert importer.import_materials(admin, exported)["skipped"] == 2
    with pytest.raises(Forbidden):
        exporter._prepare(teacher, ids, "json")


def test_zip_export_reimports_media_without_duplicate_files(context):
    repo, admin, _, storage = context
    zip_import = ZipMaterialImportService(repo, storage)
    manifest = material("image-one", [{"type": "image", "import_path": "images/demo.png", "alt": "Demo"}])
    package = io.BytesIO()
    with ZipFile(package, "w") as archive:
        archive.writestr("materials.json", json.dumps(manifest))
        archive.writestr("images/demo.png", png())
    upload = UploadFile(filename="demo.zip", file=io.BytesIO(package.getvalue()))
    material_id = zip_import.import_package(admin, upload)["created_ids"][0]
    exporter = MaterialExportService(repo, storage)
    with pytest.raises(InvalidInput, match="material_requires_zip"):
        exporter._prepare(admin, [material_id], "json")
    response = exporter.response(admin, [material_id], "zip")
    exported = response.body
    with ZipFile(io.BytesIO(exported)) as archive:
        result = json.loads(archive.read("materials.json"))
        block = result["materials"][0]["content_blocks"][0]
        assert "file_id" not in block
        assert archive.read(block["import_path"]) == png()
    repeated = zip_import.import_package(admin, UploadFile(filename="export.zip", file=io.BytesIO(exported)))
    assert repeated["skipped"] == 1
    assert len(storage.objects) == 1


def test_history_survives_failed_import_rollback(context):
    repo, admin, _, _ = context
    importer = MaterialImportService(repo)
    bad = {"materials": [material("first"), {**material("bad"), "level": "X9"}]}
    preview = importer.preview(admin, bad)[0]
    with pytest.raises(InvalidInput) as failure:
        importer.import_materials(admin, bad)
    repo.rollback()
    save_operation(repo, admin, "bad.json", "json", preview=preview, error=failure.value)
    assert repo.db.scalar(select(func.count()).select_from(LessonModel)) == 0
    result = importer.import_materials(admin, material("first"))
    save_operation(repo, admin, "good.json", "json", result=result)
    records = list_operations(repo)["items"]
    assert [item["status"] for item in records] == ["success", "failed"]
    assert records[1]["error_count"] == 1
    assert records[1]["report"]["errors"]


def test_demo_packages_cover_json_and_all_file_blocks(context):
    repo, admin, _, storage = context
    root = Path(__file__).parents[1] / "docs/demo-material-package"
    json_package = json.loads((root / "materials.json").read_text())
    assert len(MaterialImportService(repo).import_materials(admin, json_package)["created_ids"]) == 1
    zip_package = (root / "media-materials.zip").read_bytes()
    service = ZipMaterialImportService(repo, storage)
    upload = UploadFile(filename="media-materials.zip", file=io.BytesIO(zip_package))
    assert service.preview(admin, upload)["counts"]["new"] == 1
    assert len(service.import_package(admin, upload)["created_ids"]) == 1
    assert service.import_package(admin, upload)["skipped"] == 1
    assert len(storage.objects) == 4

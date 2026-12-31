import json
from pathlib import Path

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.core.errors import Forbidden, InvalidInput, Unauthenticated
from app.core.security import hasher
from app.learning.material_import import MaterialImportService
from app.learning.models import LessonModel
from app.repositories import SqlAlchemyRepository
from app.teaching.use_cases import create_teacher


def sample(uid="a0-grammar-1", *, level="A0", category="grammar"):
    return {
        "content_schema_version": 2, "material_uid": uid, "level": level,
        "category": category, "topic": "Basics", "title": "First lesson",
        "content_blocks": [{"type": "explanation", "heading": "Start", "text": "Hello"}],
    }


@pytest.fixture
def library():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        repo = SqlAlchemyRepository(db)
        admin = create_teacher(repo, hasher, "admin-import@example.test", "Admin", "admin-password-123", is_superuser=True)
        teacher = create_teacher(repo, hasher, "teacher-import@example.test", "Teacher", "teacher-password-123")
        yield MaterialImportService(repo), repo, admin, teacher
    engine.dispose()


def test_dry_run_package_a0_categories_and_repeat(library):
    service, repo, admin, _ = library
    materials = [sample(f"a0-{category}-1", category=category) for category in (
        "grammar", "vocabulary", "listening", "reading", "speaking", "writing"
    )]
    package = {"materials": materials}
    preview, _ = service.preview(admin, package)
    assert preview["counts"] == {"new": 6, "duplicate": 0, "conflict": 0, "error": 0}
    assert repo.db.scalar(select(func.count()).select_from(LessonModel)) == 0
    result = service.import_materials(admin, package)
    assert len(result["created_ids"]) == 6
    assert all(not repo.library_material(admin, material_id).published for material_id in result["created_ids"])
    again = service.import_materials(admin, package)
    assert again == {"created_ids": [], "updated_ids": [], "skipped": 6}
    assert repo.db.scalar(select(func.count()).select_from(LessonModel)) == 6


def test_v1_example_and_field_error_paths_are_validated(library):
    service, repo, admin, _ = library
    example = json.loads((Path(__file__).parents[1] / "docs/learning-material-v1.example.json").read_text())
    assert service.preview(admin, example)[0]["counts"]["new"] == 1
    imported = service.import_materials(admin, example)
    assert repo.library_material(admin, imported["created_ids"][0]).content_schema_version == 2
    assert service.preview(admin, example)[0]["counts"]["duplicate"] == 1
    broken = sample()
    broken["content_blocks"][0]["text"] = ""
    preview, _ = service.preview(admin, {"materials": [example, broken]})
    assert preview["counts"]["error"] == 1
    assert preview["items"][1]["errors"][0]["loc"] == ["content_blocks", 0, "text"]


def test_all_cefr_levels_are_accepted(library):
    service, _, admin, _ = library
    levels = ("A0", "A1", "A2", "B1", "B2", "C1", "C2")
    package = {"materials": [sample(f"level-{level}", level=level) for level in levels]}
    assert service.preview(admin, package)[0]["counts"]["new"] == len(levels)


def test_conflicts_confirmation_duplicates_and_atomicity(library):
    service, repo, admin, _ = library
    original = sample()
    created_id = service.import_materials(admin, original)["created_ids"][0]
    changed = {**original, "title": "Changed", "level": "B1"}
    package = {"materials": [changed, sample("new-one"), sample("new-one")]}
    preview, _ = service.preview(admin, package)
    assert preview["counts"] == {"new": 1, "duplicate": 1, "conflict": 1, "error": 0}
    with pytest.raises(InvalidInput) as failure:
        service.import_materials(admin, package)
    assert failure.value.errors[0]["loc"] == ["materials", 0, "material_uid"]
    assert repo.library_material_by_uid("new-one") is None
    result = service.import_materials(admin, package, overwrite_conflicts=True)
    assert result["updated_ids"] == [created_id]
    assert result["skipped"] == 1
    assert repo.library_material_by_uid(original["material_uid"]).title == "Changed"
    assert repo.library_material_by_uid(original["material_uid"]).level == "B1"
    assert repo.library_material_by_uid("new-one") is not None
    invalid = {"materials": [sample("new-two"), {**sample("bad"), "level": "Z9"}]}
    with pytest.raises(InvalidInput):
        service.import_materials(admin, invalid)
    assert repo.library_material_by_uid("new-two") is None


def test_uid_collision_inside_package_and_permissions(library):
    service, repo, admin, teacher = library
    collision = {"materials": [sample(), {**sample(), "title": "Different"}]}
    preview, _ = service.preview(admin, collision)
    assert preview["counts"]["conflict"] == 1
    assert preview["items"][1]["errors"][0]["loc"] == ["material_uid"]
    with pytest.raises(InvalidInput):
        service.import_materials(admin, collision, overwrite_conflicts=True)
    assert repo.db.scalar(select(func.count()).select_from(LessonModel)) == 0
    for actor in (teacher, None):
        with pytest.raises(Forbidden if actor else Unauthenticated):
            service.preview(actor, sample())
        with pytest.raises(Forbidden if actor else Unauthenticated):
            service.import_materials(actor, sample())


def test_import_rolls_back_if_writing_a_later_material_fails(library, monkeypatch):
    service, repo, admin, _ = library
    original = repo.replace_block_exercises
    calls = 0

    def fail_second(material_id, blocks):
        nonlocal calls
        calls += 1
        if calls == 2:
            raise RuntimeError("simulated write failure")
        return original(material_id, blocks)

    monkeypatch.setattr(repo, "replace_block_exercises", fail_second)
    with pytest.raises(RuntimeError):
        service.import_materials(admin, {"materials": [sample("first"), sample("second")]})
    assert repo.db.scalar(select(func.count()).select_from(LessonModel)) == 0

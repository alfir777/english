import json
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.auth.models import UserModel
from app.core.database import Base
from app.core.errors import Forbidden, InvalidInput, NotFound
from app.core.security import hasher
from app.learning.content_schema import validate_content_blocks
from app.learning.library import LibraryService
from app.learning.library_schemas import LibraryMaterialBody
from app.repositories import SqlAlchemyRepository
from app.teaching.models import AssignmentModel
from app.teaching.use_cases import create_teacher


def test_library_categories_ownership_copy_and_student_access():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            repo = SqlAlchemyRepository(db)
            admin = create_teacher(repo, hasher, "admin@example.test", "Admin", "admin-password-123", is_superuser=True)
            owner = create_teacher(repo, hasher, "owner@example.test", "Owner", "owner-password-123")
            other = create_teacher(repo, hasher, "other@example.test", "Other", "other-password-123")
            learner_model = UserModel(
                email="learner@example.test", name="Learner", role="adult",
                password_hash="test", level="A1", is_superuser=False,
                is_blocked=False, auth_version=0, must_change_password=False,
            )
            db.add(learner_model)
            db.flush()
            from app.auth.repositories import user_value
            learner = user_value(learner_model)
            library = LibraryService(repo)

            system = library.create(admin, {
                "material_uid": "grammar-present-simple-v1", "level": "B1",
                "category": "grammar", "topic": "Present Simple", "title": "Present Simple",
                "objective": "Use present simple", "duration_minutes": 20,
                "content_blocks": [
                    {"type": "explanation", "heading": "Form", "text": "Subject + verb"},
                    {"type": "choice", "prompt": "Choose", "options": ["go", "goes"], "answer": "goes", "explanation": "Third person"},
                ],
            })
            library.update(admin, system["id"], {"published": True})
            personal = library.create(owner, {
                "level": "A1", "category": "vocabulary", "topic": "Food", "title": "Food words",
                "content_blocks": [{"type": "vocabulary", "items": [{"word": "apple", "translation": "яблоко"}]}],
            })
            personal = library.update(owner, personal["id"], {"published": True})
            assert personal["library_type"] == "personal"
            assert library.list_materials(owner, level="A1", category="vocabulary")["total"] == 1
            assert library.list_materials(other, library_type="personal")["total"] == 0
            try:
                library.material(other, personal["id"])
            except NotFound:
                pass
            else:
                raise AssertionError("A teacher must not read another teacher's personal material")
            try:
                library.update(owner, system["id"], {"title": "Changed"})
            except Forbidden:
                pass
            else:
                raise AssertionError("Teachers cannot edit system materials")

            copied = library.copy_system(owner, system["id"])
            assert copied["id"] != system["id"]
            assert copied["material_uid"] != system["material_uid"]
            assert copied["content_blocks"] == system["content_blocks"]

            db.add(AssignmentModel(learner_id=learner.id, teacher_id=owner.id, lesson_id=personal["id"]))
            db.add(AssignmentModel(learner_id=learner.id, teacher_id=other.id, lesson_id=copied["id"]))
            db.commit()
            learner_materials = library.list_materials(learner)
            assert {item["id"] for item in learner_materials["items"]} == {personal["id"], system["id"]}
            try:
                library.update(owner, personal["id"], {"content_blocks": []})
            except Forbidden:
                pass
            else:
                raise AssertionError("Assigned material history must remain immutable")
            learner_system = library.material(learner, system["id"])
            choice = next(item for item in learner_system["content_blocks"] if item["type"] == "choice")
            assert "answer" not in choice and "explanation" not in choice
            assert choice["exercise_id"] in {item["id"] for item in learner_system["exercises"]}
            from app.learning.use_cases import LearningService
            assert LearningService(repo).submit_attempt(learner, choice["exercise_id"], "goes")["correct"]
            outsider_model = UserModel(
                email="outsider@example.test", name="Outsider", role="adult",
                password_hash="test", level="A1", is_superuser=False,
                is_blocked=False, auth_version=0, must_change_password=False,
            )
            db.add(outsider_model)
            db.flush()
            try:
                library.material(user_value(outsider_model), personal["id"])
            except NotFound:
                pass
            else:
                raise AssertionError("An unassigned learner must not read tutor-owned material")

            unfinished = library.create(owner, {
                "level": "A0", "category": "reading", "topic": "", "title": "",
                "content_blocks": [{"type": "explanation", "heading": "", "text": ""}],
            })
            assert unfinished["published"] is False
            assert unfinished["title"] == ""
            try:
                library.update(owner, unfinished["id"], {
                    "title": "Draft", "topic": "Reading", "published": True,
                })
            except InvalidInput as error:
                assert error.errors
                assert error.errors[0]["loc"][:2] == ["content_blocks", 0]
            else:
                raise AssertionError("Publishing incomplete block content must fail with field details")
    finally:
        engine.dispose()
def test_versioned_example_validates_all_documented_block_types():
    example = json.loads(
        (Path(__file__).parents[1] / "docs/learning-material-v1.example.json").read_text(encoding="utf-8")
    )
    assert example["content_schema_version"] == 1
    blocks = validate_content_blocks(example["content_blocks"])
    assert {item["type"] for item in blocks} == {
        "explanation", "examples", "table", "vocabulary", "reading", "questions",
        "choice", "multiple_choice", "fill_gaps", "matching", "free_response", "speaking", "media",
    }


def test_material_draft_request_accepts_unfinished_publication_fields():
    body = LibraryMaterialBody.model_validate({
        "csrf": "test-token",
        "level": "A0",
        "category": "grammar",
        "topic": "",
        "title": "",
        "content_blocks": [{"type": "explanation", "heading": "", "text": ""}],
    })
    assert body.level == "A0"
    assert body.title == ""
    assert body.topic == ""


def test_seed_library_content_uses_typed_blocks_and_keeps_homework_field():
    content = json.loads(
        (Path(__file__).parents[1] / "backend/app/content.json").read_text(encoding="utf-8")
    )
    assert content
    for lesson in content:
        assert lesson["homework"]
        assert "theory" not in lesson
        assert "adult_examples" not in lesson
        assert "exercises" not in lesson
        blocks = validate_content_blocks(lesson["content_blocks"])
        assert any(block["type"] == "explanation" for block in blocks)
        assert any(block["type"] in {"choice", "fill_gaps"} for block in blocks)

"""Use cases and permissions for system and tutor-owned learning materials."""

from datetime import datetime, timezone
from uuid import uuid4

from pydantic import ValidationError

from app.core.entities import User
from app.core.errors import Forbidden, InvalidInput, NotFound
from app.core.rules import require_role
from app.core.serializers import lesson_data
from app.files.service import FileService

from .content_schema import validate_content_blocks
from .services import transcript_unlocked

LEVELS = ("A0", "A1", "A2", "B1", "B2", "C1", "C2")
CATEGORIES = ("grammar", "vocabulary", "listening", "reading", "speaking", "writing")
STATUSES = ("draft", "published", "archived")


class LibraryService:
    def __init__(self, repo):
        self.repo = repo

    def list_materials(
        self, viewer: User | None, *, query: str = "", level: str | None = None,
        category: str | None = None, topic: str | None = None,
        library_type: str | None = None, status: str | None = None,
        sort: str = "position", offset: int = 0, limit: int = 50,
    ) -> dict:
        viewer = require_role(viewer, "teacher", "adult", "child", "parent")
        self._validate_filters(level, category, library_type, status, sort)
        items, total = self.repo.library_materials(
            viewer, query=query, level=level, category=category, topic=topic,
            library_type=library_type, status=status, sort=sort, offset=offset, limit=limit,
        )
        return {
            "items": [
                {**lesson_data(item, include_answers=viewer.role == "teacher"), "can_edit": self._owns(viewer, item)}
                for item in items
            ],
            "total": total,
            "limit": limit,
            "offset": offset,
        }

    def structure(self, viewer: User | None) -> dict:
        viewer = require_role(viewer, "teacher", "adult", "child", "parent")
        result = self.repo.library_materials(viewer, offset=0, limit=10000)[0]
        topics: dict[tuple[str, str], set[str]] = {}
        for item in result:
            if item.topic.strip():
                topics.setdefault((item.category, item.level), set()).add(item.topic)
        return {
            "levels": list(LEVELS),
            "categories": list(CATEGORIES),
            "topics": [
                {"category": category, "level": level, "items": sorted(names, key=str.casefold)}
                for (category, level), names in sorted(topics.items())
            ],
        }

    def material(self, viewer: User | None, material_id: int) -> dict:
        viewer = require_role(viewer, "teacher", "adult", "child", "parent")
        item = self.repo.library_material(viewer, material_id)
        if item is None:
            raise NotFound("lesson_not_found")
        released = viewer.role in {"adult", "child"} and transcript_unlocked(
            item.exercises, self.repo.latest_attempts(viewer.id, material_id)
        )
        return {**lesson_data(item, include_answers=viewer.role == "teacher", transcript_released=released), "can_edit": self._owns(viewer, item)}

    def create(self, viewer: User | None, fields: dict) -> dict:
        viewer = require_role(viewer, "teacher")
        self._validate_metadata(fields, require_complete=False)
        fields = self._validated_fields(fields)
        FileService(self.repo, None).validate_blocks(viewer, fields["content_blocks"])
        uid = fields.get("material_uid") or f"{'system' if viewer.is_superuser else f'teacher-{viewer.id}'}-{uuid4()}"
        self._validate_uid(uid)
        if self.repo.library_uid_exists(uid):
            raise InvalidInput("material_uid_taken")
        fields.pop("material_uid", None)
        fields.pop("position", None)
        legacy_position = self.repo.next_lesson_position(fields["level"])
        item = self.repo.create_lesson({
            "material_uid": uid,
            "owner_id": None if viewer.is_superuser else viewer.id,
            "position": legacy_position,
            "title": fields["title"].strip(),
            "objective": fields["objective"].strip(),
            "theory": "", "adult_examples": "", "child_examples": "", "homework": "",
            "published": False,
            **fields,
        })
        self.repo.replace_block_exercises(item.id, fields["content_blocks"])
        self.repo.sync_material_files(item.id, fields["content_blocks"])
        self.repo.commit()
        return self.material(viewer, item.id)

    def update(self, viewer: User | None, material_id: int, fields: dict) -> dict:
        viewer = require_role(viewer, "teacher")
        item = self.repo.library_material(viewer, material_id)
        if item is None:
            raise NotFound("lesson_not_found")
        if not self._owns(viewer, item):
            raise Forbidden("system_material_read_only")
        if not fields:
            raise InvalidInput("invalid_form")
        if self.repo.lesson_has_activity(material_id) and any(
            key in fields for key in {"title", "objective", "content_blocks", "level", "category", "topic", "duration_minutes"}
        ):
            raise Forbidden("material_has_activity")
        is_published = fields.get("published", item.published) and fields.get("archived") is not True
        if "content_blocks" in fields:
            fields["content_blocks"] = (
                self._blocks(fields["content_blocks"])
                if is_published
                else self._draft_blocks(fields["content_blocks"])
            )
            FileService(self.repo, None).validate_blocks(viewer, fields["content_blocks"])
        for key in ("title", "topic", "objective"):
            if key in fields and isinstance(fields[key], str):
                fields[key] = fields[key].strip()
        if is_published:
            metadata = {
                "level": fields.get("level", item.level),
                "category": fields.get("category", item.category),
                "title": fields.get("title", item.title),
                "topic": fields.get("topic", item.topic),
                "duration_minutes": fields.get("duration_minutes", item.duration_minutes),
            }
            self._validate_metadata(metadata, require_complete=True)
            self._blocks(fields.get("content_blocks", item.content_blocks or []))
        if any(key in fields and len(fields[key]) > maximum for key, maximum in (("title", 200), ("topic", 160), ("objective", 4000)) if isinstance(fields.get(key), str)):
            raise InvalidInput("invalid_material_metadata")
        if fields.get("published") is True and not (fields.get("content_blocks", item.content_blocks or []) or item.theory.strip() or item.exercises):
            raise InvalidInput(
                "material_content_required",
                errors=[{"loc": ["content_blocks"], "type": "too_few_items"}],
            )
        if fields.get("archived") is True:
            fields.update({"archived_at": datetime.now(timezone.utc), "published": False})
        elif fields.get("archived") is False:
            fields["archived_at"] = None
        fields.pop("archived", None)
        fields["content_schema_version"] = 2
        self.repo.update_lesson(material_id, fields)
        if "content_blocks" in fields:
            self.repo.replace_block_exercises(material_id, fields["content_blocks"])
            self.repo.sync_material_files(material_id, fields["content_blocks"])
        self.repo.commit()
        return self.material(viewer, material_id)

    def copy_system(self, viewer: User | None, material_id: int) -> dict:
        viewer = require_role(viewer, "teacher")
        if viewer.is_superuser:
            raise InvalidInput("system_copy_not_available")
        uid = f"teacher-{viewer.id}-{uuid4()}"
        item = self.repo.copy_library_material(material_id, viewer.id, {"material_uid": uid})
        if item is None:
            raise NotFound("lesson_not_found")
        self.repo.sync_material_files(item.id, list(item.content_blocks))
        self.repo.commit()
        return self.material(viewer, item.id)

    @staticmethod
    def _owns(viewer: User, item) -> bool:
        return item.owner_id == viewer.id if not viewer.is_superuser else item.owner_id is None

    @staticmethod
    def _validate_filters(level, category, library_type, status, sort):
        if level is not None and level not in LEVELS:
            raise InvalidInput("invalid_level")
        if category is not None and category not in CATEGORIES:
            raise InvalidInput("invalid_category")
        if library_type not in {None, "system", "personal"}:
            raise InvalidInput("invalid_library_type")
        if status is not None and status not in STATUSES:
            raise InvalidInput("invalid_material_status")
        if sort not in {"position", "title"}:
            raise InvalidInput("invalid_material_sort")

    @staticmethod
    def _validate_metadata(fields, *, require_complete: bool):
        errors = []
        if fields.get("level") not in LEVELS:
            errors.append({"loc": ["level"], "type": "invalid_choice"})
        if fields.get("category") not in CATEGORIES:
            errors.append({"loc": ["category"], "type": "invalid_choice"})
        if require_complete:
            for key in ("title", "topic"):
                if not str(fields.get(key, "")).strip():
                    errors.append({"loc": [key], "type": "missing"})
        if fields.get("duration_minutes") is not None and not 1 <= fields["duration_minutes"] <= 600:
            errors.append({"loc": ["duration_minutes"], "type": "greater_than_equal"})
        if errors:
            raise InvalidInput("invalid_material_metadata", errors=errors)

    @staticmethod
    def _validate_uid(uid: str):
        import re
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:-]{0,119}", uid):
            raise InvalidInput("invalid_material_uid")

    @staticmethod
    def _blocks(value):
        try:
            return validate_content_blocks(value)
        except ValidationError as error:
            block_types = {
                "explanation", "examples", "table", "vocabulary", "reading", "questions",
                "choice", "multiple_choice", "fill_gaps", "matching", "free_response",
                "speaking", "media", "audio", "image", "worksheet", "attachment",
            }
            issues = []
            for issue in error.errors():
                location = list(issue["loc"])
                if len(location) > 1 and location[1] in block_types:
                    location.pop(1)
                issues.append({"loc": ["content_blocks", *location], "type": issue["type"]})
            raise InvalidInput("invalid_material_content", errors=issues) from error

    @staticmethod
    def _draft_blocks(value):
        block_types = {
            "explanation", "examples", "table", "vocabulary", "reading", "questions",
            "choice", "multiple_choice", "fill_gaps", "matching", "free_response",
            "speaking", "media", "audio", "image", "worksheet", "attachment",
        }
        if not isinstance(value, list) or len(value) > 200:
            raise InvalidInput("invalid_material_content")
        for index, block in enumerate(value):
            if not isinstance(block, dict) or block.get("type") not in block_types:
                raise InvalidInput(
                    "invalid_material_content",
                    errors=[{"loc": ["content_blocks", index, "type"], "type": "invalid_block_type"}],
                )
        return value

    def _validated_fields(self, fields):
        result = dict(fields)
        result["content_blocks"] = self._draft_blocks(result.get("content_blocks", []))
        result["content_schema_version"] = 2
        result["published"] = False
        for key in ("title", "topic", "objective"):
            result[key] = str(result.get(key, "")).strip()
        return result

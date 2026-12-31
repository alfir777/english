"""Preview and atomically import versioned system library materials."""

from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError

from app.core.errors import Forbidden, InvalidInput
from app.core.rules import require_role
from app.files.service import FileService

from .content_schema import validate_content_blocks
from .library import LibraryService
from .library_schemas import ImportMaterial

FIELDS = (
    "material_uid", "level", "category", "topic", "title", "topic_position",
    "material_position", "objective", "duration_minutes", "content_blocks",
)
V1_BLOCK_TYPES = {
    "explanation", "examples", "table", "vocabulary", "reading", "questions",
    "choice", "multiple_choice", "fill_gaps", "matching", "free_response", "speaking", "media",
}


class MaterialImportService:
    def __init__(self, repo):
        self.repo = repo

    @staticmethod
    def _admin(actor):
        actor = require_role(actor, "teacher")
        if not actor.is_superuser:
            raise Forbidden("admin_required")
        return actor

    @staticmethod
    def _materials(data):
        if isinstance(data, dict) and set(data) == {"materials"}:
            data = data["materials"]
        elif isinstance(data, dict):
            data = [data]
        if not isinstance(data, list) or not data or len(data) > 200:
            raise InvalidInput("invalid_material_import", errors=[{"loc": ["materials"], "type": "invalid_package"}])
        return data

    def preview(self, actor, data, *, pending_file_ids=frozenset()):
        actor = self._admin(actor)
        raw_materials = self._materials(data)
        items = []
        seen = {}
        valid = {}
        counts = {"new": 0, "duplicate": 0, "conflict": 0, "error": 0}
        for index, raw in enumerate(raw_materials):
            uid = raw.get("material_uid") if isinstance(raw, dict) else None
            title = raw.get("title") if isinstance(raw, dict) else None
            level = raw.get("level") if isinstance(raw, dict) else None
            entry = {"index": index, "material_uid": uid, "title": title, "level": level, "status": "error", "errors": []}
            items.append(entry)
            try:
                material = ImportMaterial.model_validate(raw)
                fields = material.model_dump(exclude={"content_schema_version"})
                try:
                    fields["content_blocks"] = validate_content_blocks(fields["content_blocks"])
                except ValidationError as error:
                    issues = []
                    for issue in error.errors():
                        loc = list(issue["loc"])
                        if len(loc) > 1 and isinstance(loc[1], str):
                            loc.pop(1)
                        issues.append({"loc": ["content_blocks", *loc], "type": issue["type"]})
                    raise InvalidInput("invalid_material_content", errors=issues) from error
                if material.content_schema_version == 1:
                    for block_index, block in enumerate(fields["content_blocks"]):
                        if block["type"] not in V1_BLOCK_TYPES:
                            raise InvalidInput("invalid_material_content", errors=[{
                                "loc": ["content_blocks", block_index, "type"], "type": "invalid_block_type",
                            }])
                LibraryService._validate_metadata(fields, require_complete=True)
                for block_index, block in enumerate(fields["content_blocks"]):
                    if block.get("import_path"):
                        raise InvalidInput("file_not_available", errors=[{
                            "loc": ["content_blocks", block_index, "import_path"], "type": "media_import_unsupported",
                        }])
                FileService(self.repo, None).validate_blocks(
                    actor, fields["content_blocks"], pending_file_ids=pending_file_ids,
                )
            except ValidationError as error:
                entry["errors"] = [{"loc": list(issue["loc"]), "type": issue["type"]} for issue in error.errors()]
                counts["error"] += 1
                continue
            except InvalidInput as error:
                entry["errors"] = error.errors or [{"loc": [], "type": str(error)}]
                counts["error"] += 1
                continue
            uid = fields["material_uid"]
            entry.update(material_uid=uid, title=fields["title"], level=fields["level"])
            if uid in seen:
                status = "duplicate" if seen[uid] == fields else "conflict"
                if status == "conflict":
                    entry["errors"] = [{"loc": ["material_uid"], "type": "duplicate_uid_in_package"}]
            else:
                seen[uid] = fields
                existing = self.repo.library_material_by_uid(uid)
                if existing is None:
                    status = "new"
                    valid[index] = fields
                elif existing.owner_id is not None:
                    status = "conflict"
                    entry["errors"] = [{"loc": ["material_uid"], "type": "personal_uid_taken"}]
                else:
                    previous = {key: getattr(existing, key) for key in FIELDS}
                    previous["content_blocks"] = list(existing.content_blocks)
                    status = "duplicate" if previous == fields else "conflict"
                    if status == "conflict":
                        valid[index] = fields
                        if self.repo.lesson_has_activity(existing.id):
                            entry["errors"] = [{"loc": ["material_uid"], "type": "material_has_activity"}]
            entry["status"] = status
            counts[status] += 1
        return {"counts": counts, "items": items}, valid

    def import_materials(self, actor, data, *, overwrite_conflicts=False):
        actor = self._admin(actor)
        preview, valid = self.preview(actor, data)
        blocked = [item for item in preview["items"] if item["status"] == "error" or (
            item["status"] == "conflict" and (not overwrite_conflicts or item["errors"])
        )]
        if blocked:
            raise InvalidInput("invalid_material_import", errors=[
                {"loc": ["materials", item["index"], *error["loc"]], "type": error["type"]}
                for item in blocked for error in (item["errors"] or [{"loc": ["material_uid"], "type": "conflict_requires_confirmation"}])
            ])
        created = []
        updated = []
        try:
            for index, fields in valid.items():
                status = preview["items"][index]["status"]
                if status == "conflict":
                    existing = self.repo.library_material_by_uid(fields["material_uid"])
                    position = (
                        self.repo.next_lesson_position(fields["level"])
                        if fields["level"] != existing.level else existing.position
                    )
                    self.repo.update_lesson(existing.id, {
                        **fields, "position": position, "content_schema_version": 2,
                        "published": False, "archived_at": None,
                    })
                    self.repo.replace_block_exercises(existing.id, fields["content_blocks"])
                    self.repo.sync_material_files(existing.id, fields["content_blocks"])
                    updated.append(existing.id)
                elif status == "new":
                    item = self.repo.create_lesson({
                        **fields, "content_schema_version": 2, "owner_id": None,
                        "position": self.repo.next_lesson_position(fields["level"]),
                        "theory": "", "adult_examples": "", "child_examples": "", "homework": "",
                        "published": False,
                    })
                    self.repo.replace_block_exercises(item.id, fields["content_blocks"])
                    self.repo.sync_material_files(item.id, fields["content_blocks"])
                    created.append(item.id)
            self.repo.commit()
        except IntegrityError as error:
            self.repo.rollback()
            raise InvalidInput("material_uid_taken", errors=[{
                "loc": ["materials"], "type": "concurrent_import_conflict",
            }]) from error
        except Exception:
            self.repo.rollback()
            raise
        return {"created_ids": created, "updated_ids": updated, "skipped": preview["counts"]["duplicate"]}

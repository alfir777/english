"""File lifecycle and access rules shared by editor and future importers."""

from uuid import UUID, uuid4

from app.core.errors import Forbidden, InvalidInput, NotFound, Unavailable
from app.core.rules import require_role

from .inspection import inspect_upload

FILE_BLOCKS = {"audio", "image", "worksheet", "attachment"}


def file_data(item) -> dict:
    return {
        "id": item.id, "name": item.name, "mime_type": item.mime_type,
        "size": item.size, "owner_id": item.owner_id, "is_system": item.is_system,
        "uploaded_at": item.uploaded_at, "sha256": item.sha256, "details": item.details,
    }


class FileService:
    def __init__(self, repo, storage):
        self.repo = repo
        self.storage = storage

    def _manageable(self, viewer, item) -> bool:
        return bool(viewer.role == "teacher" and (viewer.is_superuser and item.is_system or not viewer.is_superuser and not item.is_system and item.owner_id == viewer.id))

    def _accessible(self, viewer, item) -> bool:
        if self._manageable(viewer, item):
            return True
        if viewer.role == "parent" and not self.repo.parent_has_children(viewer.id):
            return False
        for material_id in self.repo.file_material_ids(item.id):
            if self.repo.library_material(viewer, material_id) is not None:
                return True
        return False

    def validate_blocks(self, viewer, blocks: list[dict], *, pending_file_ids=frozenset()) -> None:
        for index, block in enumerate(blocks):
            if block.get("type") not in FILE_BLOCKS:
                continue
            file_id = block.get("file_id")
            if file_id in pending_file_ids:
                continue
            if file_id is not None and not isinstance(file_id, str):
                raise InvalidInput("file_not_available", errors=[{"loc": ["content_blocks", index, "file_id"], "type": "invalid_file"}])
            if not file_id:
                if block.get("import_path"):
                    raise InvalidInput("file_not_available", errors=[{"loc": ["content_blocks", index, "file_id"], "type": "invalid_file"}])
                continue  # drafts may contain an unfilled file block
            try:
                UUID(file_id)
            except ValueError as error:
                raise InvalidInput("file_not_available", errors=[{"loc": ["content_blocks", index, "file_id"], "type": "invalid_file"}]) from error
            item = self.repo.file(file_id, for_update=True)
            if item is None or item.pending_delete or not self._accessible(viewer, item):
                raise InvalidInput("file_not_available", errors=[{"loc": ["content_blocks", index, "file_id"], "type": "invalid_file"}])
            expected = {
                "audio": "audio/", "image": "image/", "worksheet": "application/pdf", "attachment": "application/",
            }[block["type"]]
            if not item.mime_type.startswith(expected):
                raise InvalidInput("invalid_file_format", errors=[{"loc": ["content_blocks", index, "file_id"], "type": "invalid_file"}])

    def upload(self, viewer, upload):
        viewer = require_role(viewer, "teacher")
        if not self.storage:
            raise Unavailable("file_storage_unavailable")
        source, fields = inspect_upload(upload)
        file_id = str(uuid4())
        key = f"learning/{file_id}/{fields['sha256']}"
        try:
            self.storage.put(key, source, fields["mime_type"])
            try:
                item = self.repo.add_file({"id": file_id, "object_key": key, "owner_id": viewer.id, "is_system": viewer.is_superuser, **fields})
                self.repo.commit()
            except Exception:
                self.repo.rollback()
                self.storage.delete(key)
                raise
            return file_data(item)
        except Exception as error:
            if isinstance(error, (InvalidInput, Forbidden, Unavailable)):
                raise
            raise Unavailable("file_storage_unavailable") from error
        finally:
            source.close()

    def stage_system_file(self, viewer, source, fields):
        """Upload and add metadata to the caller's transaction; return its object key."""
        viewer = require_role(viewer, "teacher")
        if not viewer.is_superuser:
            raise Forbidden("admin_required")
        if not self.storage:
            raise Unavailable("file_storage_unavailable")
        file_id = str(uuid4())
        key = f"learning/{file_id}/{fields['sha256']}"
        try:
            self.storage.put(key, source, fields["mime_type"])
        except Exception as error:
            # A failed multipart upload may already have created the object.
            try:
                self.storage.delete(key)
            except Exception:
                pass
            raise Unavailable("file_storage_unavailable") from error
        try:
            self.repo.add_file({"id": file_id, "object_key": key, "owner_id": viewer.id,
                                "is_system": True, **fields})
        except Exception:
            try:
                self.storage.delete(key)
            except Exception:
                pass
            raise
        return file_id, key

    def list(self, viewer):
        viewer = require_role(viewer, "teacher")
        items = self.repo.system_files() if viewer.is_superuser else self.repo.own_files(viewer.id) + self.repo.published_system_files()
        return [file_data(item) for item in items if self._accessible(viewer, item)]

    def link(self, viewer, file_id: str, *, download: bool = False):
        viewer = require_role(viewer, "teacher", "adult", "child", "parent")
        item = self.repo.file(file_id)
        if item is None or item.pending_delete or not self._accessible(viewer, item):
            raise NotFound("file_not_available")
        if not self.storage:
            raise Unavailable("file_storage_unavailable")
        try:
            return {"url": self.storage.url(item.object_key, item.name, download=download), "expires_in": self.storage.expiration,
                    "name": item.name, "mime_type": item.mime_type, "size": item.size}
        except Exception as error:
            raise Unavailable("file_storage_unavailable") from error

    def delete(self, viewer, file_id: str):
        viewer = require_role(viewer, "teacher")
        item = self.repo.file(file_id, for_update=True)
        if item is None or not self._manageable(viewer, item):
            raise NotFound("file_not_available")
        if self.repo.file_in_use(file_id):
            raise Forbidden("file_in_use")
        if not self.storage:
            raise Unavailable("file_storage_unavailable")
        if not item.pending_delete:
            item.pending_delete = True
            self.repo.commit()
        try:
            self.storage.delete(item.object_key)
        except Exception as error:
            raise Unavailable("file_storage_unavailable") from error
        try:
            self.repo.remove_file(item)
            self.repo.commit()
        except Exception as error:
            self.repo.rollback()
            raise Unavailable("file_storage_unavailable") from error


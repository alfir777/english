from sqlalchemy import delete, func, select

from app.auth.models import UserModel
from app.files.models import MaterialFileModel, StoredFileModel
from app.learning.models import LessonModel


class FileRepositoryMixin:
    def system_file_by_sha256(self, sha256: str, mime_type: str, size: int):
        return self.db.scalar(select(StoredFileModel).where(
            StoredFileModel.sha256 == sha256, StoredFileModel.mime_type == mime_type,
            StoredFileModel.size == size, StoredFileModel.is_system.is_(True),
            StoredFileModel.pending_delete.is_(False),
        ).order_by(StoredFileModel.uploaded_at).limit(1))
    def parent_has_children(self, parent_id: int) -> bool:
        return self.db.scalar(select(UserModel.id).where(UserModel.parent_id == parent_id).limit(1)) is not None

    def file(self, file_id: str, *, for_update: bool = False):
        if for_update:
            return self.db.scalar(select(StoredFileModel).where(StoredFileModel.id == file_id).with_for_update())
        return self.db.get(StoredFileModel, file_id)

    def own_files(self, owner_id: int):
        return self.db.scalars(select(StoredFileModel).where(StoredFileModel.owner_id == owner_id, StoredFileModel.pending_delete.is_(False)).order_by(StoredFileModel.uploaded_at.desc())).all()

    def system_files(self):
        return self.db.scalars(select(StoredFileModel).where(StoredFileModel.is_system.is_(True), StoredFileModel.pending_delete.is_(False)).order_by(StoredFileModel.uploaded_at.desc())).all()

    def published_system_files(self):
        return self.db.scalars(
            select(StoredFileModel).join(MaterialFileModel).join(LessonModel, LessonModel.id == MaterialFileModel.material_id)
            .where(StoredFileModel.is_system.is_(True), StoredFileModel.pending_delete.is_(False),
                   LessonModel.owner_id.is_(None), LessonModel.published.is_(True), LessonModel.archived_at.is_(None))
            .distinct().order_by(StoredFileModel.uploaded_at.desc())
        ).all()

    def file_material_ids(self, file_id: str) -> list[int]:
        return list(self.db.scalars(select(MaterialFileModel.material_id).where(MaterialFileModel.file_id == file_id)).all())

    def file_in_use(self, file_id: str) -> bool:
        return bool(self.db.scalar(select(func.count()).select_from(MaterialFileModel).where(MaterialFileModel.file_id == file_id)))

    def add_file(self, fields: dict):
        item = StoredFileModel(**fields)
        self.db.add(item)
        self.db.flush()
        return item

    def remove_file(self, item):
        self.db.delete(item)

    def sync_material_files(self, material_id: int, blocks: list[dict]):
        ids = {block["file_id"] for block in blocks if block.get("type") in {"audio", "image", "worksheet", "attachment"} and block.get("file_id")}
        self.db.execute(delete(MaterialFileModel).where(MaterialFileModel.material_id == material_id))
        for file_id in ids:
            self.db.add(MaterialFileModel(material_id=material_id, file_id=file_id))
        self.db.flush()

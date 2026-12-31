"""Portable exports of system learning materials."""

import copy
import json
from pathlib import PurePosixPath
from tempfile import SpooledTemporaryFile
from urllib.parse import parse_qs, urlsplit
from zipfile import ZIP_STORED, ZipFile, ZipInfo

from fastapi.responses import Response

from app.core.errors import InvalidInput, NotFound, Unavailable
from app.files.inspection import MIME

from .content_schema import validate_content_blocks
from .library_schemas import ImportMaterial
from .material_import import FIELDS, MaterialImportService
from .zip_import import MAX_ARCHIVE, MAX_FILES, MAX_JSON, MAX_UNPACKED

FILE_TYPES = {"audio", "image", "worksheet", "attachment"}


class MaterialExportService:
    def __init__(self, repo, storage):
        self.repo = repo
        self.storage = storage

    def _prepare(self, actor, ids, format):
        MaterialImportService._admin(actor)
        if not ids or len(ids) > 200 or len(set(ids)) != len(ids):
            raise InvalidInput("invalid_material_export")
        materials = []
        media = {}
        total_size = 0
        for material_id in ids:
            item = self.repo.library_material(actor, material_id)
            if item is None or item.owner_id is not None:
                raise NotFound("material_not_found")
            fields = {key: copy.deepcopy(getattr(item, key)) for key in FIELDS}
            fields["content_schema_version"] = 2
            blocks = fields["content_blocks"] = copy.deepcopy(list(item.content_blocks))
            for block in blocks:
                if isinstance(block.get("url"), str):
                    query = parse_qs(urlsplit(block["url"]).query)
                    if {key.lower() for key in query} & {"x-amz-signature", "signature", "awsaccesskeyid"}:
                        raise InvalidInput("invalid_material_export")
                if block.get("type") not in FILE_TYPES or not block.get("file_id"):
                    continue
                if format == "json":
                    raise InvalidInput("material_requires_zip")
                file_id = block.pop("file_id")
                stored = self.repo.file(file_id)
                if stored is None or stored.pending_delete or not stored.is_system:
                    raise InvalidInput("file_not_available")
                extension = PurePosixPath(stored.name).suffix.lower()
                if extension not in MIME or MIME[extension] != stored.mime_type:
                    raise InvalidInput("invalid_file_format")
                path = f"media/{stored.sha256}{extension}"
                block.pop("import_path", None)
                block["import_path"] = path
                if path not in media:
                    media[path] = stored
                    total_size += stored.size
            try:
                normalized = ImportMaterial.model_validate(fields)
                validate_content_blocks(normalized.content_blocks)
            except Exception as error:
                raise InvalidInput("invalid_material_export") from error
            materials.append(fields)
        manifest = json.dumps({"materials": materials}, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        if len(manifest) > MAX_JSON:
            raise InvalidInput("invalid_material_export")
        if format == "zip" and (len(media) + 1 > MAX_FILES or total_size + len(manifest) > MAX_UNPACKED):
            raise InvalidInput("invalid_material_export")
        return manifest, media

    def response(self, actor, ids, format):
        manifest, media = self._prepare(actor, ids, format)
        if format == "json":
            return Response(manifest, media_type="application/json", headers={
                "Content-Disposition": 'attachment; filename="materials.json"',
            })
        if not self.storage:
            raise Unavailable("file_storage_unavailable")
        output = SpooledTemporaryFile(max_size=8 * 1024 * 1024)
        try:
            with ZipFile(output, "w", compression=ZIP_STORED) as archive:
                archive.writestr("materials.json", manifest)
                for path, stored in media.items():
                    with SpooledTemporaryFile(max_size=8 * 1024 * 1024) as source:
                        try:
                            self.storage.download(stored.object_key, source)
                        except Exception as error:
                            raise Unavailable("file_storage_unavailable") from error
                        source.seek(0)
                        entry = ZipInfo(path)
                        entry.compress_type = ZIP_STORED
                        with archive.open(entry, "w") as target:
                            while chunk := source.read(1024 * 1024):
                                target.write(chunk)
            if output.tell() > MAX_ARCHIVE:
                raise InvalidInput("invalid_material_export")
            output.seek(0)
            content = output.read()
        except Exception:
            output.close()
            raise
        output.close()
        return Response(content, media_type="application/zip", headers={
            "Content-Disposition": 'attachment; filename="materials.zip"',
        })

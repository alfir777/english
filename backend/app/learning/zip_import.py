"""Bounded ZIP package inspection and transactional system material import."""

import copy
import json
import stat
import zipfile
from collections import Counter
from io import BytesIO
from pathlib import PurePosixPath
from types import SimpleNamespace
from uuid import NAMESPACE_URL, uuid5

from app.core.errors import InvalidInput
from app.files.inspection import MIME, inspect_upload
from app.files.service import FileService

from .material_import import MaterialImportService

MAX_ARCHIVE = 100 * 1024 * 1024
MAX_UNPACKED = 250 * 1024 * 1024
MAX_FILES = 250
MAX_JSON = 10 * 1024 * 1024
MAX_RATIO = 200


def _error(kind, path=None):
    return {"loc": ["archive", path] if path else ["archive"], "type": kind}


def _safe_path(name):
    if not name or "\\" in name or "\x00" in name or name.startswith("/") or ":" in name:
        return False
    parts = name.rstrip("/").split("/")
    return all(part not in {"", ".", ".."} for part in parts) and PurePosixPath(name).as_posix() == name


def _block_accepts(kind, mime):
    expected = {"audio": "audio/", "image": "image/", "worksheet": "application/pdf",
                "attachment": "application/"}.get(kind)
    return bool(expected and mime.startswith(expected))


class ZipMaterialImportService:
    def __init__(self, repo, storage):
        self.repo = repo
        self.storage = storage
        self.materials = MaterialImportService(repo)

    def _read(self, upload):
        upload.file.seek(0)
        content = upload.file.read(MAX_ARCHIVE + 1)
        if len(content) > MAX_ARCHIVE:
            raise InvalidInput("invalid_material_import", errors=[_error("archive_too_large")])
        try:
            archive = zipfile.ZipFile(BytesIO(content))
            members = archive.infolist()
            if len(members) > MAX_FILES or sum(item.file_size for item in members) > MAX_UNPACKED:
                raise InvalidInput("invalid_material_import", errors=[_error("archive_limits_exceeded")])
            files = {}
            for item in members:
                name = item.filename
                if not _safe_path(name) or (item.external_attr >> 16) and stat.S_ISLNK(item.external_attr >> 16):
                    raise InvalidInput("invalid_material_import", errors=[_error("unsafe_archive_path", name)])
                if item.flag_bits & 1 or item.compress_type not in {zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED}:
                    raise InvalidInput("invalid_material_import", errors=[_error("unsupported_archive_entry", name)])
                if item.file_size and item.file_size > max(item.compress_size, 1) * MAX_RATIO:
                    raise InvalidInput("invalid_material_import", errors=[_error("archive_limits_exceeded", name)])
                if item.is_dir():
                    continue
                if name in files:
                    raise InvalidInput("invalid_material_import", errors=[_error("duplicate_archive_path", name)])
                files[name] = item
            if "materials.json" not in files or files["materials.json"].file_size > MAX_JSON:
                raise InvalidInput("invalid_material_import", errors=[_error("missing_or_large_manifest")])
            with archive.open(files["materials.json"]) as source:
                data = json.loads(source.read(MAX_JSON + 1).decode("utf-8"))
            return archive, files, data
        except InvalidInput:
            raise
        except (zipfile.BadZipFile, zipfile.LargeZipFile, OSError, UnicodeError,
                json.JSONDecodeError, RuntimeError, EOFError, ValueError) as error:
            raise InvalidInput("invalid_material_import", errors=[_error("invalid_archive")]) from error

    def _inspect(self, archive, files, data):
        raw = self.materials._materials(data)
        references = {}
        for index, material in enumerate(raw):
            if not isinstance(material, dict):
                continue
            blocks = material.get("content_blocks")
            for block_index, block in enumerate(blocks if isinstance(blocks, list) else []):
                if isinstance(block, dict) and isinstance(block.get("import_path"), str) and block["import_path"]:
                    path = block["import_path"]
                    references.setdefault(path, []).append((index, block_index, block.get("type")))
        media = {}
        issues = []
        for path in files:
            if path == "materials.json":
                continue
            if PurePosixPath(path).suffix.lower() not in MIME:
                media[path] = {"status": "unsupported", "size": files[path].file_size}
                continue
            try:
                with archive.open(files[path]) as member:
                    source, fields = inspect_upload(SimpleNamespace(filename=path, file=member))
                source.close()
                existing = self.repo.system_file_by_sha256(fields["sha256"], fields["mime_type"], fields["size"])
                media[path] = {"status": "reused" if existing else "new", "fields": fields,
                               "file_id": existing.id if existing else None, "size": fields["size"]}
            except InvalidInput as error:
                media[path] = {"status": "unsupported", "size": files[path].file_size}
                issues.append({"path": path, "type": str(error)})
            except (zipfile.BadZipFile, OSError, RuntimeError, EOFError, ValueError) as error:
                raise InvalidInput("invalid_material_import", errors=[_error("invalid_archive", path)]) from error
        transformed = copy.deepcopy(data)
        transformed_raw = self.materials._materials(transformed)
        pending = set()
        for path, locations in references.items():
            item = media.get(path)
            for index, block_index, kind in locations:
                issue = None
                if item is None:
                    issue = "missing_import_file"
                elif item["status"] == "unsupported" or not _block_accepts(kind, item["fields"]["mime_type"]):
                    issue = "unsupported_import_file"
                if issue:
                    issues.append({"index": index, "loc": ["content_blocks", block_index, "import_path"], "type": issue, "path": path})
                else:
                    file_id = item["file_id"] or str(uuid5(NAMESPACE_URL, item["fields"]["sha256"]))
                    if item["file_id"] is None:
                        pending.add(file_id)
                    block = transformed_raw[index]["content_blocks"][block_index]
                    block.pop("import_path")
                    block["file_id"] = file_id
        return transformed, media, references, pending, issues

    def _prepare(self, actor, upload):
        actor = self.materials._admin(actor)
        archive, files, data = self._read(upload)
        try:
            transformed, media, refs, pending, issues = self._inspect(archive, files, data)
            preview, _ = self.materials.preview(actor, transformed, pending_file_ids=pending)
        except Exception:
            archive.close()
            raise
        for issue in issues:
            if "index" not in issue:
                continue
            item = preview["items"][issue["index"]]
            if item["status"] != "error":
                preview["counts"][item["status"]] -= 1
                preview["counts"]["error"] += 1
            item["status"] = "error"
            item["errors"].append({"loc": issue["loc"], "type": issue["type"], "path": issue["path"]})
        unused = [path for path in media if path not in refs]
        fingerprints = Counter(
            (item["fields"]["sha256"], item["fields"]["mime_type"], item["fields"]["size"])
            for path, item in media.items() if path in refs and item["status"] != "unsupported"
        )
        preview["media"] = {
            "count": len(media), "total_size": sum(item["size"] for item in media.values()),
            "reused": sum(item["status"] == "reused" for path, item in media.items() if path in refs),
            "duplicates": sum(value - 1 for value in fingerprints.values()),
            "missing": sorted(path for path in refs if path not in media),
            "unsupported": sorted({path for path, item in media.items() if item["status"] == "unsupported"}
                                  | {issue["path"] for issue in issues if issue["type"] == "unsupported_import_file"}),
            "unused": sorted(unused),
        }
        preview["archive_errors"] = [
            {"loc": ["archive", path], "type": "unsupported_import_file"}
            for path, item in media.items() if item["status"] == "unsupported" and path not in refs
        ]
        return archive, transformed, media, refs, pending, preview

    def preview(self, actor, upload):
        archive, _, _, _, _, preview = self._prepare(actor, upload)
        archive.close()
        return preview

    def import_package(self, actor, upload, *, overwrite_conflicts=False):
        archive, data, media, refs, _, preview = self._prepare(actor, upload)
        blocked = [item for item in preview["items"] if item["status"] == "error" or (
            item["status"] == "conflict" and (not overwrite_conflicts or item["errors"]))]
        if blocked or preview["archive_errors"]:
            archive.close()
            raise InvalidInput("invalid_material_import", errors=[
                {"loc": ["materials", item["index"], *issue["loc"]], "type": issue["type"]}
                for item in blocked for issue in (item["errors"] or [{"loc": ["material_uid"], "type": "conflict_requires_confirmation"}])
            ] + preview["archive_errors"])
        keys = []
        try:
            paths = {}
            by_hash = {}
            for path in refs:
                item = media[path]
                fingerprint = (item["fields"]["sha256"], item["fields"]["mime_type"], item["fields"]["size"])
                if fingerprint not in by_hash:
                    existing = self.repo.system_file_by_sha256(*fingerprint)
                    if existing:
                        by_hash[fingerprint] = existing.id
                    else:
                        with archive.open(path) as member:
                            source, fields = inspect_upload(SimpleNamespace(filename=path, file=member))
                        try:
                            file_id, key = FileService(self.repo, self.storage).stage_system_file(actor, source, fields)
                            keys.append(key)
                            by_hash[fingerprint] = file_id
                        finally:
                            source.close()
                paths[path] = by_hash[fingerprint]
            raw = self.materials._materials(data)
            original = self.materials._materials(json.loads(archive.read("materials.json")))
            for new_material, old_material in zip(raw, original, strict=True):
                for new_block, old_block in zip(new_material["content_blocks"], old_material["content_blocks"], strict=True):
                    if old_block.get("import_path"):
                        new_block["file_id"] = paths[old_block["import_path"]]
            result = self.materials.import_materials(actor, data, overwrite_conflicts=overwrite_conflicts)
            return result
        except Exception:
            self.repo.rollback()
            for key in keys:
                try:
                    self.storage.delete(key)
                except Exception:
                    pass
            raise
        finally:
            archive.close()

"""Bounded upload inspection using signatures and container contents."""

import hashlib
import io
import zipfile
from pathlib import Path
from tempfile import SpooledTemporaryFile
from xml.etree import ElementTree

from fastapi import UploadFile
from mutagen import File as audio_file
from mutagen import MutagenError
from PIL import Image, UnidentifiedImageError
from pypdf import PdfReader
from pypdf.errors import PdfReadError

from app.core.errors import InvalidInput

MAX_BYTES = 50 * 1024 * 1024
MIME = {
    ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg",
    ".m4a": "audio/mp4", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".png": "image/png", ".webp": "image/webp", ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


def _signature(source, extension: str) -> bool:
    source.seek(0)
    head = source.read(32)
    if extension == ".mp3":
        return head.startswith(b"ID3") or (len(head) > 1 and head[0] == 0xff and head[1] & 0xe0 == 0xe0)
    if extension == ".wav":
        return head.startswith(b"RIFF") and head[8:12] == b"WAVE"
    if extension == ".ogg":
        return head.startswith(b"OggS")
    if extension == ".m4a":
        return head[4:8] == b"ftyp" and head[8:12] in {b"M4A ", b"M4B ", b"isom", b"mp42"}
    if extension in {".jpg", ".jpeg"}:
        return head.startswith(b"\xff\xd8\xff")
    if extension == ".png":
        return head.startswith(b"\x89PNG\r\n\x1a\n")
    if extension == ".webp":
        return head.startswith(b"RIFF") and head[8:12] == b"WEBP"
    if extension == ".pdf":
        source.seek(0, 2)
        source.seek(-min(source.tell(), 2048), 2)
        tail = source.read()
        return head.startswith(b"%PDF-") and b"%%EOF" in tail
    if extension in {".docx", ".pptx", ".xlsx"}:
        expected = {".docx": "word/document.xml", ".pptx": "ppt/presentation.xml", ".xlsx": "xl/workbook.xml"}[extension]
        root = {".docx": "document", ".pptx": "presentation", ".xlsx": "workbook"}[extension]
        try:
            with zipfile.ZipFile(source) as archive:
                names = set(archive.namelist())
                if "[Content_Types].xml" not in names or expected not in names or len(names) >= 10000:
                    return False
                if sum(info.file_size for info in archive.infolist()) > 100 * 1024 * 1024:
                    return False
                if archive.getinfo(expected).file_size > 25 * 1024 * 1024:
                    return False
                types = ElementTree.fromstring(archive.read("[Content_Types].xml"))
                content = ElementTree.fromstring(archive.read(expected))
                return types.tag.rsplit("}", 1)[-1] == "Types" and content.tag.rsplit("}", 1)[-1] == root
        except (zipfile.BadZipFile, zipfile.LargeZipFile, OSError, ValueError, ElementTree.ParseError):
            return False
    return False


def inspect_upload(upload: UploadFile):
    name = Path((upload.filename or "").replace("\\", "/")).name.strip()
    extension = Path(name).suffix.lower()
    if not name or len(name) > 255 or extension not in MIME:
        raise InvalidInput("invalid_file_format")
    limit = MAX_BYTES if extension in {".mp3", ".wav", ".ogg", ".m4a"} else 25 * 1024 * 1024
    source = SpooledTemporaryFile(max_size=1024 * 1024)
    digest = hashlib.sha256()
    size = 0
    try:
        while chunk := upload.file.read(1024 * 1024):
            size += len(chunk)
            if size > limit:
                raise InvalidInput("file_too_large")
            digest.update(chunk)
            source.write(chunk)
        if not size or not _signature(source, extension):
            raise InvalidInput("invalid_file_format")
        details: dict = {}
        if extension in {".jpg", ".jpeg", ".png", ".webp"}:
            try:
                source.seek(0)
                with Image.open(source) as image:
                    expected = "jpeg" if extension in {".jpg", ".jpeg"} else extension.lstrip(".")
                    if image.format.lower() != expected:
                        raise InvalidInput("invalid_file_format")
                    details = {"width": image.width, "height": image.height}
                    image.verify()
            except (UnidentifiedImageError, OSError, ValueError, SyntaxError) as error:
                raise InvalidInput("invalid_file_format") from error
        elif extension in {".mp3", ".wav", ".ogg", ".m4a"}:
            source.seek(0)
            try:
                parsed = audio_file(io.BytesIO(source.read()))
                if parsed is None or parsed.info.length <= 0:
                    raise ValueError("No audio stream")
                details = {"duration_seconds": round(parsed.info.length, 2)}
            except (MutagenError, ValueError, OSError, TypeError) as error:
                raise InvalidInput("invalid_file_format") from error
        elif extension == ".pdf":
            source.seek(0)
            try:
                document = PdfReader(source, strict=True)
                if document.is_encrypted or not 1 <= len(document.pages) <= 2000:
                    raise InvalidInput("invalid_file_format")
                details = {"pages": len(document.pages)}
            except (PdfReadError, OSError, ValueError, TypeError) as error:
                raise InvalidInput("invalid_file_format") from error
        source.seek(0)
        return source, {"name": name, "mime_type": MIME[extension], "size": size, "sha256": digest.hexdigest(), "details": details}
    except Exception:
        source.close()
        raise

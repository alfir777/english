from functools import lru_cache

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile

from app.auth.dependencies import check_csrf, current_user
from app.core.config import get_settings
from app.core.entities import User
from app.dependencies import get_repo
from app.repositories import SqlAlchemyRepository

from .service import FileService
from .storage import ObjectStorage

router = APIRouter(prefix="/files", tags=["files"])


@lru_cache
def storage_adapter():
    settings = get_settings()
    return ObjectStorage(settings) if settings.s3_ready else None


def get_files(repo: SqlAlchemyRepository = Depends(get_repo)) -> FileService:
    return FileService(repo, storage_adapter())


@router.post("")
def upload_file(request: Request, file: UploadFile = File(...), csrf: str = Form(...),
                      user: User | None = Depends(current_user), files: FileService = Depends(get_files)):
    check_csrf(request, csrf)
    return files.upload(user, file)


@router.get("")
def list_files(user: User | None = Depends(current_user), files: FileService = Depends(get_files)):
    return files.list(user)


@router.get("/{file_id}/link")
def file_link(file_id: str, download: bool = Query(False), user: User | None = Depends(current_user), files: FileService = Depends(get_files)):
    return files.link(user, file_id, download=download)


@router.delete("/{file_id}")
def delete_file(request: Request, file_id: str, csrf: str = Query(...), user: User | None = Depends(current_user), files: FileService = Depends(get_files)):
    check_csrf(request, csrf)
    files.delete(user, file_id)
    return {"ok": True}

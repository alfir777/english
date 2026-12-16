from fastapi import Depends

from app.core.config import get_settings
from app.dependencies import get_repo
from app.teaching.ports import TeachingRepository
from app.teaching.use_cases import TeacherService


def get_teacher(repo: TeachingRepository = Depends(get_repo)) -> TeacherService:
    return TeacherService(repo, get_settings().app_config)

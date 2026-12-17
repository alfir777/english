from fastapi import Depends

from app.core.config import get_settings
from app.core.security import hasher
from app.dependencies import get_repo
from app.teaching.ports import TeachingRepository
from app.teaching.students import StudentService
from app.teaching.use_cases import TeacherService


def get_teacher(repo: TeachingRepository = Depends(get_repo)) -> TeacherService:
    return TeacherService(repo, get_settings().app_config)


def get_student_service(
    repo: TeachingRepository = Depends(get_repo),
) -> StudentService:
    return StudentService(repo, hasher)

from fastapi import Depends

from app.dependencies import get_repo
from app.learning.ports import LearningRepository
from app.learning.use_cases import LearningService


def get_learning(repo: LearningRepository = Depends(get_repo)) -> LearningService:
    return LearningService(repo)

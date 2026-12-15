from fastapi import Depends

from app.core.security import hasher
from app.dependencies import get_repo
from app.families.ports import FamilyRepository
from app.families.use_cases import FamilyService


def get_family(repo: FamilyRepository = Depends(get_repo)) -> FamilyService:
    return FamilyService(repo, hasher)

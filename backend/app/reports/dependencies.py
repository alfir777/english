from fastapi import Depends

from app.dependencies import get_repo
from app.reports.ports import ReportRepository
from app.reports.use_cases import ReportService


def get_reports(repo: ReportRepository = Depends(get_repo)) -> ReportService:
    return ReportService(repo)

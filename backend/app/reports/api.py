from fastapi import APIRouter, Depends, Request

from app.auth.dependencies import check_csrf, current_user
from app.core.entities import User
from app.http import localized_response
from app.reports.dependencies import get_reports
from app.reports.schemas import IssueBody
from app.reports.use_cases import ReportService

router = APIRouter()


@router.post("/reports")
def report_issue(
    request: Request,
    body: IssueBody,
    reports: ReportService = Depends(get_reports),
    user: User | None = Depends(current_user),
):
    check_csrf(request, body.csrf)
    reports.report_issue(user, body.message, body.recipient_tutor_id)
    return localized_response(request, "report_received")

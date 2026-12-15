from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.entities import IssueReport
from app.reports.models import IssueReportModel


class ReportRepositoryMixin:
    def reports(self, limit: int) -> list[IssueReport]:
        items = self.db.scalars(
            select(IssueReportModel)
            .options(selectinload(IssueReportModel.user))
            .order_by(IssueReportModel.created_at.desc())
            .limit(limit)
        ).all()
        return [
            IssueReport(id=x.id, user_name=x.user.name, message=x.message)
            for x in items
        ]

    def add_report(self, user_id: int, message: str) -> None:
        self.db.add(IssueReportModel(user_id=user_id, message=message))

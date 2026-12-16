from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.entities import IssueReport
from app.reports.models import IssueReportModel
from app.teaching.models import TutorStudentLinkModel


class ReportRepositoryMixin:
    def reports_for_teacher(self, teacher_id: int, limit: int) -> list[IssueReport]:
        items = self.db.scalars(
            select(IssueReportModel)
            .join(
                TutorStudentLinkModel,
                TutorStudentLinkModel.student_id == IssueReportModel.user_id,
            )
            .where(
                TutorStudentLinkModel.tutor_id == teacher_id,
                TutorStudentLinkModel.status == "active",
                IssueReportModel.recipient_tutor_id == teacher_id,
            )
            .options(selectinload(IssueReportModel.user))
            .order_by(IssueReportModel.created_at.desc())
            .limit(limit)
        ).all()
        return [
            IssueReport(id=x.id, user_name=x.user.name, message=x.message)
            for x in items
        ]

    def reports_for_admin(self, limit: int) -> list[IssueReport]:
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

    def add_report(
        self, user_id: int, message: str, recipient_tutor_id: int | None
    ) -> None:
        self.db.add(
            IssueReportModel(
                user_id=user_id, message=message, recipient_tutor_id=recipient_tutor_id
            )
        )

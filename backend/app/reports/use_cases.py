from app.core.entities import User
from app.core.errors import NotFound
from app.core.rules import require_role

from .ports import ReportRepository
from .services import report_message


class ReportService:
    def __init__(self, repo: ReportRepository):
        self.repo = repo

    def report_issue(
        self, reporter: User | None, message: str, recipient_tutor_id: int | None = None
    ) -> None:
        reporter = require_role(reporter, "adult", "parent", "child")
        message = report_message(message)
        if recipient_tutor_id is not None and (
            reporter.role == "parent"
            or not self.repo.active_link(recipient_tutor_id, reporter.id)
        ):
            raise NotFound("not_found")
        self.repo.add_report(reporter.id, message, recipient_tutor_id)
        self.repo.commit()

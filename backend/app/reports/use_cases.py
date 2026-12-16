from app.core.entities import User
from app.core.rules import require_role

from .ports import ReportRepository
from .services import report_message


class ReportService:
    def __init__(self, repo: ReportRepository):
        self.repo = repo

    def report_issue(self, reporter: User | None, message: str) -> None:
        reporter = require_role(reporter, "adult", "parent", "child")
        message = report_message(message)
        self.repo.add_report(reporter.id, message)
        self.repo.commit()

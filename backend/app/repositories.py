from sqlalchemy import select
from sqlalchemy.orm import Session

from app.admin.repositories import AdminRepositoryMixin
from app.auth.repositories import AuthRepositoryMixin
from app.families.repositories import FamilyRepositoryMixin
from app.files.repositories import FileRepositoryMixin
from app.learning.repositories import LearningRepositoryMixin
from app.notifications.repositories import NotificationsRepositoryMixin
from app.reports.repositories import ReportRepositoryMixin
from app.teaching.repositories import TeachingRepositoryMixin
from app.teaching.schedule_repositories import ScheduleRepositoryMixin


class SqlAlchemyRepository(
    AdminRepositoryMixin,
    AuthRepositoryMixin,
    FamilyRepositoryMixin,
    FileRepositoryMixin,
    LearningRepositoryMixin,
    NotificationsRepositoryMixin,
    TeachingRepositoryMixin,
    ScheduleRepositoryMixin,
    ReportRepositoryMixin,
):
    def __init__(self, db: Session):
        self.db = db

    def health(self) -> None:
        self.db.execute(select(1))

    def commit(self) -> None:
        self.db.commit()

    def rollback(self) -> None:
        self.db.rollback()

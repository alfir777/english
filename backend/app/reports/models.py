from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.time import utcnow

if TYPE_CHECKING:
    from app.auth.models import UserModel


class IssueReportModel(Base):
    __tablename__ = "issue_reports"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    recipient_tutor_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", name="fk_issue_reports_recipient_tutor_id_users"),
        index=True,
    )
    message: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )
    user: Mapped["UserModel"] = relationship(foreign_keys=[user_id])

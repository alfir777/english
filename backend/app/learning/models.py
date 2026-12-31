from datetime import datetime
from typing import TYPE_CHECKING
from uuid import uuid4

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.time import utcnow

if TYPE_CHECKING:
    from app.auth.models import UserModel
    from app.teaching.models import AssignmentModel


class LessonModel(Base):
    __tablename__ = "lessons"
    id: Mapped[int] = mapped_column(primary_key=True)
    level: Mapped[str] = mapped_column(String(2), index=True)
    position: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(200))
    objective: Mapped[str] = mapped_column(Text)
    theory: Mapped[str] = mapped_column(Text)
    adult_examples: Mapped[str] = mapped_column(Text)
    child_examples: Mapped[str] = mapped_column(Text)
    homework: Mapped[str] = mapped_column(Text, default="")
    published: Mapped[bool] = mapped_column(Boolean, default=False)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Library metadata is additive so existing lessons, assignments and attempts
    # retain their primary keys and relationships.
    material_uid: Mapped[str] = mapped_column(String(120), nullable=False, default=lambda: f"material-{uuid4()}")
    owner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    category: Mapped[str] = mapped_column(String(24), nullable=False, default="grammar")
    topic: Mapped[str] = mapped_column(String(160), nullable=False, default="General")
    topic_position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    material_position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    duration_minutes: Mapped[int | None] = mapped_column(Integer)
    content_schema_version: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    content_blocks: Mapped[list[dict]] = mapped_column(JSON, nullable=False, default=list)
    exercises: Mapped[list["ExerciseModel"]] = relationship(
        back_populates="lesson",
        cascade="all, delete-orphan",
        order_by="ExerciseModel.position",
    )
    __table_args__ = (
        UniqueConstraint("level", "position"),
        Index("uq_lessons_material_uid", "material_uid", unique=True),
        Index("ix_lessons_library_location", "category", "level", "topic_position", "material_position"),
    )


class ExerciseModel(Base):
    __tablename__ = "exercises"
    id: Mapped[int] = mapped_column(primary_key=True)
    lesson_id: Mapped[int] = mapped_column(ForeignKey("lessons.id"))
    position: Mapped[int] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(String(10))
    prompt: Mapped[str] = mapped_column(Text)
    options: Mapped[list[str]] = mapped_column(JSON, default=list)
    answer: Mapped[str] = mapped_column(String(300))
    explanation: Mapped[str] = mapped_column(Text)
    source_block_position: Mapped[int | None] = mapped_column(Integer)
    lesson: Mapped["LessonModel"] = relationship(back_populates="exercises")


class AttemptModel(Base):
    __tablename__ = "attempts"
    id: Mapped[int] = mapped_column(primary_key=True)
    learner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    exercise_id: Mapped[int] = mapped_column(ForeignKey("exercises.id"))
    response: Mapped[str] = mapped_column(String(500))
    correct: Mapped[bool] = mapped_column(Boolean)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )
    exercise: Mapped["ExerciseModel"] = relationship()
    learner: Mapped["UserModel"] = relationship()


class HomeworkSubmission(Base):
    __tablename__ = "homework_submissions"
    id: Mapped[int] = mapped_column(primary_key=True)
    assignment_id: Mapped[int] = mapped_column(
        ForeignKey("assignments.id"), unique=True
    )
    learner_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    text: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )
    assignment: Mapped["AssignmentModel"] = relationship()


class MaterialImportOperation(Base):
    __tablename__ = "material_import_operations"

    id: Mapped[int] = mapped_column(primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    administrator_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    administrator_name: Mapped[str] = mapped_column(String(120), nullable=False)
    source_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    format: Mapped[str] = mapped_column(String(4), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False)
    created_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    skipped_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    error_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    report: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)

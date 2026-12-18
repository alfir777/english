"""Recurring lesson rules and per-occurrence exceptions.

Revision ID: 0007_recurring_lessons
Revises: 0006_tutor_schedule
"""

import sqlalchemy as sa
from alembic import op

revision = "0007_recurring_lessons"
down_revision = "0006_tutor_schedule"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "recurring_lesson_series",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("teacher_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("profile_id", sa.Integer(), sa.ForeignKey("student_profiles.id"), nullable=False),
        sa.Column("title", sa.String(120), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("time_zone", sa.String(64), nullable=False),
        sa.Column("local_start", sa.DateTime(), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=False),
        sa.Column("rrule", sa.String(500), nullable=False),
        sa.Column("interval", sa.Integer(), nullable=False),
        sa.Column("ends_at", sa.DateTime()),
        sa.Column("count", sa.Integer()),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("materialized_through", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("interval > 0", name="ck_recurring_series_interval"),
        sa.CheckConstraint("duration_minutes BETWEEN 15 AND 480", name="ck_recurring_series_duration"),
        sa.CheckConstraint("(ends_at IS NULL) OR (count IS NULL)", name="ck_recurring_series_end_mode"),
    )
    op.create_index("ix_recurring_lesson_series_teacher_id", "recurring_lesson_series", ["teacher_id"])
    with op.batch_alter_table("schedule_events") as batch:
        batch.add_column(sa.Column("recurrence_series_id", sa.Integer(), nullable=True))
        batch.add_column(sa.Column("recurrence_key", sa.String(32), nullable=True))
        batch.create_foreign_key("fk_schedule_events_recurrence_series_id", "recurring_lesson_series", ["recurrence_series_id"], ["id"])
        batch.create_unique_constraint("uq_schedule_occurrence", ["recurrence_series_id", "recurrence_key"])
    op.create_table(
        "recurring_lesson_exceptions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("series_id", sa.Integer(), sa.ForeignKey("recurring_lesson_series.id", ondelete="CASCADE"), nullable=False),
        sa.Column("recurrence_key", sa.String(32), nullable=False),
        sa.Column("action", sa.String(20), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True)),
        sa.Column("ends_at", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("series_id", "recurrence_key", name="uq_recurring_exception"),
        sa.CheckConstraint("action IN ('cancelled', 'moved')", name="ck_recurring_exception_action"),
    )


def downgrade():
    op.drop_table("recurring_lesson_exceptions")
    with op.batch_alter_table("schedule_events") as batch:
        batch.drop_constraint("uq_schedule_occurrence", type_="unique")
        batch.drop_constraint("fk_schedule_events_recurrence_series_id", type_="foreignkey")
        batch.drop_column("recurrence_key")
        batch.drop_column("recurrence_series_id")
    op.drop_index("ix_recurring_lesson_series_teacher_id", table_name="recurring_lesson_series")
    op.drop_table("recurring_lesson_series")

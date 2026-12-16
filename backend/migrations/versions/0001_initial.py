"""Initial learning platform schema.

Revision ID: 0001_initial
Revises:
"""

import sqlalchemy as sa
from alembic import op

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("users",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("email", sa.String(320), unique=True),
        sa.Column("username", sa.String(80), unique=True),
        sa.Column("password_hash", sa.String(256), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("role", sa.String(20), nullable=False),
        sa.Column("parent_id", sa.Integer(), sa.ForeignKey("users.id")),
        sa.Column("level", sa.String(2), nullable=False),
        sa.Column("auth_version", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_table("settings", sa.Column("key", sa.String(100), primary_key=True), sa.Column("value", sa.String(500), nullable=False))
    op.create_table("lessons",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("level", sa.String(2), nullable=False), sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(200), nullable=False), sa.Column("objective", sa.Text(), nullable=False),
        sa.Column("theory", sa.Text(), nullable=False), sa.Column("adult_examples", sa.Text(), nullable=False),
        sa.Column("child_examples", sa.Text(), nullable=False), sa.Column("homework", sa.Text(), nullable=False),
        sa.Column("published", sa.Boolean(), nullable=False), sa.UniqueConstraint("level", "position"))
    op.create_index("ix_lessons_level", "lessons", ["level"])
    op.create_table("exercises",
        sa.Column("id", sa.Integer(), primary_key=True), sa.Column("lesson_id", sa.Integer(), sa.ForeignKey("lessons.id"), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False), sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("prompt", sa.Text(), nullable=False), sa.Column("options", sa.JSON(), nullable=False),
        sa.Column("answer", sa.String(300), nullable=False), sa.Column("explanation", sa.Text(), nullable=False))
    op.create_table("assignments",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("learner_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("teacher_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("lesson_id", sa.Integer(), sa.ForeignKey("lessons.id"), nullable=False),
        sa.Column("feedback", sa.Text(), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_assignments_learner_id", "assignments", ["learner_id"])
    op.create_table("attempts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("learner_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("exercise_id", sa.Integer(), sa.ForeignKey("exercises.id"), nullable=False),
        sa.Column("response", sa.String(500), nullable=False), sa.Column("correct", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_attempts_learner_id", "attempts", ["learner_id"])
    op.create_table("homework_submissions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("assignment_id", sa.Integer(), sa.ForeignKey("assignments.id"), unique=True, nullable=False),
        sa.Column("learner_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("text", sa.Text(), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_table("password_resets",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("token_hash", sa.String(64), unique=True, nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used", sa.Boolean(), nullable=False))
    op.create_index("ix_password_resets_user_id", "password_resets", ["user_id"])
    op.create_table("issue_reports",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_issue_reports_user_id", "issue_reports", ["user_id"])


def downgrade():
    op.drop_index("ix_issue_reports_user_id", table_name="issue_reports")
    op.drop_table("issue_reports")
    op.drop_index("ix_password_resets_user_id", table_name="password_resets")
    op.drop_table("password_resets")
    op.drop_table("homework_submissions")
    op.drop_index("ix_attempts_learner_id", table_name="attempts")
    op.drop_table("attempts")
    op.drop_index("ix_assignments_learner_id", table_name="assignments")
    op.drop_table("assignments")
    op.drop_table("exercises")
    op.drop_index("ix_lessons_level", table_name="lessons")
    op.drop_table("lessons")
    op.drop_table("settings")
    op.drop_table("users")

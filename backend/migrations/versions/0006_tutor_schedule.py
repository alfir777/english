"""Teacher-owned lesson schedule and unavailable intervals.

Revision ID: 0006_tutor_schedule
Revises: 0005_email_free_accounts
"""

import sqlalchemy as sa
from alembic import op

revision = "0006_tutor_schedule"
down_revision = "0005_email_free_accounts"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "schedule_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("teacher_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("profile_id", sa.Integer(), sa.ForeignKey("student_profiles.id")),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("title", sa.String(120), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("time_zone", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("kind IN ('lesson', 'blocked')", name="ck_schedule_event_kind"),
        sa.CheckConstraint("status IN ('active', 'cancelled')", name="ck_schedule_event_status"),
        sa.CheckConstraint("ends_at > starts_at", name="ck_schedule_event_times"),
    )
    op.create_index(
        "ix_schedule_events_teacher_interval",
        "schedule_events", ["teacher_id", "starts_at", "ends_at"],
    )
    if op.get_bind().dialect.name == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")
        op.execute(
            "ALTER TABLE schedule_events ADD CONSTRAINT ex_schedule_no_overlap "
            "EXCLUDE USING gist (teacher_id WITH =, "
            "tstzrange(starts_at, ends_at, '[)') WITH &&) "
            "WHERE (status = 'active')"
        )


def downgrade():
    if op.get_bind().dialect.name == "postgresql":
        op.execute("ALTER TABLE schedule_events DROP CONSTRAINT ex_schedule_no_overlap")
    op.drop_index("ix_schedule_events_teacher_interval", table_name="schedule_events")
    op.drop_table("schedule_events")

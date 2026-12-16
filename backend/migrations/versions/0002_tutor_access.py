"""Add tutor links and an explicit system administrator permission.

Revision ID: 0002_tutor_access
Revises: 0001_initial
"""

import sqlalchemy as sa
from alembic import op

revision = "0002_tutor_access"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("is_superuser", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_table(
        "tutor_student_links",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tutor_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("student_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("approved_by_user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("status IN ('active', 'revoked')", name="ck_tutor_student_link_status"),
        sa.UniqueConstraint("tutor_id", "student_id"),
    )
    op.create_index("ix_tutor_student_links_tutor_id", "tutor_student_links", ["tutor_id"])
    op.create_index("ix_tutor_student_links_student_id", "tutor_student_links", ["student_id"])
    with op.batch_alter_table("issue_reports") as batch:
        batch.add_column(sa.Column("recipient_tutor_id", sa.Integer(), sa.ForeignKey("users.id", name="fk_issue_reports_recipient_tutor_id_users")))
        batch.create_index("ix_issue_reports_recipient_tutor_id", ["recipient_tutor_id"])


def downgrade():
    with op.batch_alter_table("issue_reports") as batch:
        batch.drop_index("ix_issue_reports_recipient_tutor_id")
        batch.drop_column("recipient_tutor_id")
    op.drop_index("ix_tutor_student_links_student_id", table_name="tutor_student_links")
    op.drop_index("ix_tutor_student_links_tutor_id", table_name="tutor_student_links")
    op.drop_table("tutor_student_links")
    with op.batch_alter_table("users") as batch:
        batch.drop_column("is_superuser")

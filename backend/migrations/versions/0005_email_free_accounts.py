"""Support provisional student accounts and one-time recovery codes.

Revision ID: 0005_email_free_accounts
Revises: 0004_student_profiles
"""

import sqlalchemy as sa
from alembic import op

revision = "0005_email_free_accounts"
down_revision = "0004_student_profiles"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("users") as batch:
        batch.add_column(
            sa.Column("must_change_password", sa.Boolean(), nullable=False, server_default=sa.false())
        )
        batch.add_column(
            sa.Column(
                "provisioned_by_tutor_id", sa.Integer(),
                sa.ForeignKey("users.id", name="fk_users_provisioned_by_tutor_id_users"),
            )
        )
    op.create_table(
        "recovery_codes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("code_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("used", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_recovery_codes_user_id", "recovery_codes", ["user_id"])


def downgrade():
    op.drop_index("ix_recovery_codes_user_id", table_name="recovery_codes")
    op.drop_table("recovery_codes")
    with op.batch_alter_table("users") as batch:
        batch.drop_column("provisioned_by_tutor_id")
        batch.drop_column("must_change_password")

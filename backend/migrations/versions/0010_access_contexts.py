"""Short-lived admin impersonation and teacher preview sessions.

Revision ID: 0010_access_contexts
Revises: 0009_student_booking
"""

import sqlalchemy as sa
from alembic import op

revision = "0010_access_contexts"
down_revision = "0009_student_booking"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "access_contexts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("mode", sa.String(length=30), nullable=False),
        sa.Column("actor_id", sa.Integer(), nullable=False),
        sa.Column("actor_auth_version", sa.Integer(), nullable=False),
        sa.Column("target_id", sa.Integer()),
        sa.Column("target_auth_version", sa.Integer()),
        sa.Column("student_profile_id", sa.Integer()),
        sa.Column("reason", sa.String(length=500)),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True)),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["target_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["student_profile_id"], ["student_profiles.id"], ondelete="CASCADE"
        ),
        sa.UniqueConstraint("token_hash", name="uq_access_context_token_hash"),
    )
    op.create_index("ix_access_contexts_mode", "access_contexts", ["mode"])
    op.create_index("ix_access_contexts_actor_id", "access_contexts", ["actor_id"])
    op.create_index("ix_access_contexts_target_id", "access_contexts", ["target_id"])
    op.create_index(
        "ix_access_contexts_student_profile_id",
        "access_contexts",
        ["student_profile_id"],
    )
    op.create_index("ix_access_contexts_expires_at", "access_contexts", ["expires_at"])


def downgrade():
    op.drop_index("ix_access_contexts_expires_at", table_name="access_contexts")
    op.drop_index(
        "ix_access_contexts_student_profile_id", table_name="access_contexts"
    )
    op.drop_index("ix_access_contexts_target_id", table_name="access_contexts")
    op.drop_index("ix_access_contexts_actor_id", table_name="access_contexts")
    op.drop_index("ix_access_contexts_mode", table_name="access_contexts")
    op.drop_table("access_contexts")

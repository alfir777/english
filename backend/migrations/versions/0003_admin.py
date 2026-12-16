"""Add account blocking, lesson archiving, and administration audit.

Revision ID: 0003_admin
Revises: 0002_tutor_access
"""

import sqlalchemy as sa
from alembic import op

revision = "0003_admin"
down_revision = "0002_tutor_access"
branch_labels = None
depends_on = None


def upgrade():
    # Earlier development startup could create this table before Alembic ran.
    # Check each object so an interrupted upgrade can finish without losing data.
    inspector = sa.inspect(op.get_bind())
    if "is_blocked" not in {column["name"] for column in inspector.get_columns("users")}:
        with op.batch_alter_table("users") as batch:
            batch.add_column(
                sa.Column("is_blocked", sa.Boolean(), nullable=False, server_default=sa.false())
            )
    if "archived_at" not in {column["name"] for column in inspector.get_columns("lessons")}:
        with op.batch_alter_table("lessons") as batch:
            batch.add_column(sa.Column("archived_at", sa.DateTime(timezone=True)))
    if not inspector.has_table("admin_audit_events"):
        op.create_table(
            "admin_audit_events",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("actor_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("action", sa.String(80), nullable=False),
            sa.Column("target_type", sa.String(30), nullable=False),
            sa.Column("target_id", sa.Integer(), nullable=False),
            sa.Column("details", sa.JSON(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
    existing_indexes = {
        index["name"] for index in sa.inspect(op.get_bind()).get_indexes("admin_audit_events")
    }
    for name, column in (
        ("ix_admin_audit_events_actor_id", "actor_id"),
        ("ix_admin_audit_events_action", "action"),
        ("ix_admin_audit_events_created_at", "created_at"),
    ):
        if name not in existing_indexes:
            op.create_index(name, "admin_audit_events", [column])


def downgrade():
    op.drop_index("ix_admin_audit_events_created_at", table_name="admin_audit_events")
    op.drop_index("ix_admin_audit_events_action", table_name="admin_audit_events")
    op.drop_index("ix_admin_audit_events_actor_id", table_name="admin_audit_events")
    op.drop_table("admin_audit_events")
    with op.batch_alter_table("lessons") as batch:
        batch.drop_column("archived_at")
    with op.batch_alter_table("users") as batch:
        batch.drop_column("is_blocked")

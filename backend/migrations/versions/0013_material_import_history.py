"""Persist import results independently of imported materials.

Revision ID: 0013_material_import_history
Revises: 0012_learning_files
"""

import sqlalchemy as sa
from alembic import op

revision = "0013_material_import_history"
down_revision = "0012_learning_files"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "material_import_operations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("administrator_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("administrator_name", sa.String(120), nullable=False),
        sa.Column("source_filename", sa.String(255), nullable=False),
        sa.Column("format", sa.String(4), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("created_count", sa.Integer(), nullable=False),
        sa.Column("updated_count", sa.Integer(), nullable=False),
        sa.Column("skipped_count", sa.Integer(), nullable=False),
        sa.Column("error_count", sa.Integer(), nullable=False),
        sa.Column("report", sa.JSON(), nullable=False),
    )
    op.create_index("ix_material_import_operations_administrator_id", "material_import_operations", ["administrator_id"])


def downgrade():
    op.drop_index("ix_material_import_operations_administrator_id", table_name="material_import_operations")
    op.drop_table("material_import_operations")

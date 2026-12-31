"""Private file metadata and material references.

Revision ID: 0012_learning_files
Revises: 0011_learning_library
"""

import sqlalchemy as sa
from alembic import op

revision = "0012_learning_files"
down_revision = "0011_learning_library"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "stored_files",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("object_key", sa.String(255), nullable=False, unique=True),
        sa.Column("mime_type", sa.String(120), nullable=False),
        sa.Column("size", sa.BigInteger(), nullable=False),
        sa.Column("owner_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("is_system", sa.Boolean(), nullable=False),
        sa.Column("pending_delete", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("uploaded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("sha256", sa.String(64), nullable=False),
        sa.Column("details", sa.JSON(), nullable=False),
    )
    op.create_index("ix_stored_files_owner_id", "stored_files", ["owner_id"])
    op.create_table(
        "material_files",
        sa.Column("material_id", sa.Integer(), sa.ForeignKey("lessons.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("file_id", sa.String(36), sa.ForeignKey("stored_files.id", ondelete="RESTRICT"), primary_key=True),
    )
    op.create_index("ix_material_files_file_id", "material_files", ["file_id"])


def downgrade():
    op.drop_index("ix_material_files_file_id", table_name="material_files")
    op.drop_table("material_files")
    op.drop_index("ix_stored_files_owner_id", table_name="stored_files")
    op.drop_table("stored_files")

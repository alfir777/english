"""Add scalable library metadata to existing lessons.

Revision ID: 0011_learning_library
Revises: 0010_access_contexts
"""

import sqlalchemy as sa
from alembic import op

revision = "0011_learning_library"
down_revision = "0010_access_contexts"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("exercises", sa.Column("source_block_position", sa.Integer(), nullable=True))
    op.add_column("lessons", sa.Column("material_uid", sa.String(120), nullable=True))
    op.add_column("lessons", sa.Column("owner_id", sa.Integer(), nullable=True))
    op.add_column("lessons", sa.Column("category", sa.String(24), nullable=True))
    op.add_column("lessons", sa.Column("topic", sa.String(160), nullable=True))
    op.add_column("lessons", sa.Column("topic_position", sa.Integer(), nullable=True))
    op.add_column("lessons", sa.Column("material_position", sa.Integer(), nullable=True))
    op.add_column("lessons", sa.Column("duration_minutes", sa.Integer(), nullable=True))
    op.add_column("lessons", sa.Column("content_schema_version", sa.Integer(), nullable=True))
    op.add_column("lessons", sa.Column("content_blocks", sa.JSON(), nullable=True))

    connection = op.get_bind()
    connection.execute(
        sa.text(
            "UPDATE lessons SET material_uid = 'legacy-lesson-' || id, "
            "category = 'grammar', topic = title, topic_position = position, material_position = position, "
            "content_schema_version = 1, content_blocks = '[]'"
        )
    )
    with op.batch_alter_table("lessons") as batch:
        batch.alter_column("material_uid", existing_type=sa.String(120), nullable=False)
        batch.alter_column("category", existing_type=sa.String(24), nullable=False)
        batch.alter_column("topic", existing_type=sa.String(160), nullable=False)
        batch.alter_column("topic_position", existing_type=sa.Integer(), nullable=False)
        batch.alter_column("material_position", existing_type=sa.Integer(), nullable=False)
        batch.alter_column("content_schema_version", existing_type=sa.Integer(), nullable=False)
        batch.alter_column("content_blocks", existing_type=sa.JSON(), nullable=False)
        batch.create_foreign_key(
            "fk_lessons_owner_id_users", "users", ["owner_id"], ["id"], ondelete="CASCADE"
        )
    op.create_index("uq_lessons_material_uid", "lessons", ["material_uid"], unique=True)
    op.create_index("ix_lessons_owner_id", "lessons", ["owner_id"])
    op.create_index(
        "ix_lessons_library_location", "lessons", ["category", "level", "topic_position", "material_position"]
    )


def downgrade():
    op.drop_index("ix_lessons_library_location", table_name="lessons")
    op.drop_index("ix_lessons_owner_id", table_name="lessons")
    op.drop_index("uq_lessons_material_uid", table_name="lessons")
    op.drop_column("exercises", "source_block_position")
    with op.batch_alter_table("lessons") as batch:
        batch.drop_constraint("fk_lessons_owner_id_users", type_="foreignkey")
        batch.drop_column("content_blocks")
        batch.drop_column("content_schema_version")
        batch.drop_column("duration_minutes")
        batch.drop_column("topic_position")
        batch.drop_column("material_position")
        batch.drop_column("topic")
        batch.drop_column("category")
        batch.drop_column("owner_id")
        batch.drop_column("material_uid")

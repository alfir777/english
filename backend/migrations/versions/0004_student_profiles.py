"""Add teacher-owned student profiles and single-use invitations.

Revision ID: 0004_student_profiles
Revises: 0003_admin
"""

import sqlalchemy as sa
from alembic import op

revision = "0004_student_profiles"
down_revision = "0003_admin"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "student_profiles",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tutor_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("account_id", sa.Integer(), sa.ForeignKey("users.id")),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("level", sa.String(2), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("archived", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("tutor_id", "account_id"),
    )
    op.create_index("ix_student_profiles_tutor_id", "student_profiles", ["tutor_id"])
    op.create_index("ix_student_profiles_account_id", "student_profiles", ["account_id"])
    op.create_table(
        "student_invitations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("profile_id", sa.Integer(), sa.ForeignKey("student_profiles.id"), nullable=False),
        sa.Column("token", sa.String(128), nullable=False, unique=True),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("accepted_at", sa.DateTime(timezone=True)),
        sa.Column("accepted_by_user_id", sa.Integer(), sa.ForeignKey("users.id")),
        sa.CheckConstraint(
            "status IN ('pending', 'accepted', 'revoked')",
            name="ck_student_invitation_status",
        ),
    )
    op.create_index("ix_student_invitations_profile_id", "student_invitations", ["profile_id"])
    op.create_table(
        "student_notes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("profile_id", sa.Integer(), sa.ForeignKey("student_profiles.id"), nullable=False),
        sa.Column("author_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_student_notes_profile_id", "student_notes", ["profile_id"])
    op.execute(
        sa.text(
            "INSERT INTO student_profiles "
            "(tutor_id, account_id, name, level, notes, archived, created_at) "
            "SELECT links.tutor_id, users.id, users.name, users.level, '', false, links.approved_at "
            "FROM tutor_student_links AS links "
            "JOIN users ON users.id = links.student_id"
        )
    )


def downgrade():
    op.drop_index("ix_student_notes_profile_id", table_name="student_notes")
    op.drop_table("student_notes")
    op.drop_index("ix_student_invitations_profile_id", table_name="student_invitations")
    op.drop_table("student_invitations")
    op.drop_index("ix_student_profiles_account_id", table_name="student_profiles")
    op.drop_index("ix_student_profiles_tutor_id", table_name="student_profiles")
    op.drop_table("student_profiles")

"""Teacher availability and student self-service booking.

Revision ID: 0009_student_booking
Revises: 0008_notifications
"""

import sqlalchemy as sa
from alembic import op

revision = "0009_student_booking"
down_revision = "0008_notifications"
branch_labels = None
depends_on = None


def _ensure_table(table_name, columns, primary_key):
    """Create a table or validate a table created before Alembic tracked it."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table(table_name):
        op.create_table(table_name, *columns)
        return

    actual_columns = {column["name"] for column in inspector.get_columns(table_name)}
    expected_columns = {column.name for column in columns}
    missing = expected_columns - actual_columns
    if missing:
        raise RuntimeError(
            f"Existing {table_name} table is incompatible with migration 0009; "
            f"missing columns: {', '.join(sorted(missing))}. "
            "Back up and repair the table before upgrading."
        )

    actual_primary_key = set(
        inspector.get_pk_constraint(table_name).get("constrained_columns") or ()
    )
    if actual_primary_key != {primary_key}:
        raise RuntimeError(
            f"Existing {table_name} table has an incompatible primary key; "
            f"expected {primary_key}. Back up and repair the table before upgrading."
        )

    foreign_keys = {
        (
            tuple(fk.get("constrained_columns") or ()),
            fk.get("referred_table"),
            tuple(fk.get("referred_columns") or ()),
        )
        for fk in inspector.get_foreign_keys(table_name)
    }
    if (("teacher_id",), "users", ("id",)) not in foreign_keys:
        raise RuntimeError(
            f"Existing {table_name} table is missing its teacher_id → users.id "
            "foreign key. Back up and repair the table before upgrading."
        )


def upgrade():
    _ensure_table(
        "teacher_booking_settings",
        [
            sa.Column(
                "teacher_id",
                sa.Integer(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                primary_key=True,
            ),
            sa.Column(
                "enabled", sa.Boolean(), nullable=False, server_default=sa.false()
            ),
            sa.Column("time_zone", sa.String(64), nullable=False, server_default="UTC"),
            sa.Column("weekly_hours", sa.JSON(), nullable=False, server_default="[]"),
            sa.Column(
                "duration_minutes", sa.Integer(), nullable=False, server_default="60"
            ),
            sa.Column(
                "buffer_minutes", sa.Integer(), nullable=False, server_default="0"
            ),
            sa.Column(
                "min_notice_minutes",
                sa.Integer(),
                nullable=False,
                server_default="1440",
            ),
            sa.Column(
                "horizon_days", sa.Integer(), nullable=False, server_default="60"
            ),
            sa.Column(
                "cancel_notice_minutes",
                sa.Integer(),
                nullable=False,
                server_default="1440",
            ),
            sa.Column(
                "reschedule_notice_minutes",
                sa.Integer(),
                nullable=False,
                server_default="1440",
            ),
        ],
        "teacher_id",
    )
    _ensure_table(
        "teacher_booking_exceptions",
        [
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column(
                "teacher_id",
                sa.Integer(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("local_date", sa.String(10), nullable=False),
            sa.Column("starts_at", sa.String(5)),
            sa.Column("ends_at", sa.String(5)),
            sa.Column(
                "available", sa.Boolean(), nullable=False, server_default=sa.false()
            ),
        ],
        "id",
    )

    inspector = sa.inspect(op.get_bind())
    existing_indexes = {
        tuple(index["column_names"])
        for index in inspector.get_indexes("teacher_booking_exceptions")
    }
    if ("teacher_id", "local_date") not in existing_indexes:
        op.create_index(
            "ix_teacher_booking_exception_date",
            "teacher_booking_exceptions",
            ["teacher_id", "local_date"],
        )


def downgrade():
    op.drop_index(
        "ix_teacher_booking_exception_date", table_name="teacher_booking_exceptions"
    )
    op.drop_table("teacher_booking_exceptions")
    op.drop_table("teacher_booking_settings")

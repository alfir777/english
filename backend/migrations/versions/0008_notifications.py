"""Add private in-app notifications.

Revision ID: 0008_notifications
Revises: 0007_recurring_lessons
"""

import sqlalchemy as sa
from alembic import op

revision = "0008_notifications"
down_revision = "0007_recurring_lessons"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    table_exists = "notifications" in inspector.get_table_names()

    if not table_exists:
        op.create_table(
            "notifications",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("recipient_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("event_key", sa.String(180), nullable=False),
            sa.Column("event_type", sa.String(60), nullable=False),
            sa.Column("data", sa.JSON(), nullable=False),
            sa.Column("related_type", sa.String(40)),
            sa.Column("related_id", sa.Integer()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("read_at", sa.DateTime(timezone=True)),
            sa.UniqueConstraint("recipient_id", "event_key", name="uq_notification_recipient_event"),
        )
        inspector = sa.inspect(bind)
    else:
        expected = {
            "id", "recipient_id", "event_key", "event_type", "data",
            "related_type", "related_id", "created_at", "read_at",
        }
        actual = {column["name"] for column in inspector.get_columns("notifications")}
        if not expected.issubset(actual):
            missing = ", ".join(sorted(expected - actual))
            raise RuntimeError(
                "Existing notifications table has an incompatible schema; "
                f"missing columns: {missing}. Back up and repair the table before upgrading."
            )

    unique_pairs = {
        tuple(constraint["column_names"])
        for constraint in inspector.get_unique_constraints("notifications")
    }
    unique_pairs.update(
        tuple(index["column_names"])
        for index in inspector.get_indexes("notifications")
        if index.get("unique")
    )
    if ("recipient_id", "event_key") not in unique_pairs:
        op.create_index(
            "uq_notification_recipient_event", "notifications",
            ["recipient_id", "event_key"], unique=True,
        )

    existing_indexes = {
        tuple(index["column_names"])
        for index in inspector.get_indexes("notifications")
    }
    for name, columns in (
        ("ix_notifications_recipient_created", ["recipient_id", "created_at"]),
        ("ix_notifications_recipient_read", ["recipient_id", "read_at"]),
    ):
        if tuple(columns) not in existing_indexes:
            op.create_index(name, "notifications", columns)


def downgrade():
    op.drop_table("notifications")

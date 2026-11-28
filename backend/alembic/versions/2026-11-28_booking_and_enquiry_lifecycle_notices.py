"""Bookings and enquiries remember the once-only lifecycle notices the maintenance job sends.

Rows that already expired are marked as told, so the first run doesn't notify about old history.

Revision ID: 6a1d4e8b2c7f
Revises: 3c9e7d2a1b54
Create Date: 2026-11-28
"""

import sqlalchemy as sa

from alembic import op

revision = "6a1d4e8b2c7f"
down_revision = "3c9e7d2a1b54"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("booking", sa.Column("expiry_notified_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("booking", sa.Column("reminder_sent_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("quote_enquiry", sa.Column("expiry_notified_at", sa.DateTime(timezone=True), nullable=True))
    op.execute("UPDATE booking SET expiry_notified_at = updated_at WHERE status = 'expired'")
    op.execute("UPDATE quote_enquiry SET expiry_notified_at = updated_at WHERE status = 'expired'")


def downgrade() -> None:
    op.drop_column("quote_enquiry", "expiry_notified_at")
    op.drop_column("booking", "reminder_sent_at")
    op.drop_column("booking", "expiry_notified_at")

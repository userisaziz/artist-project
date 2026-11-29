"""booking_items

A booking holds one or more services (booking_item); each picked add-on belongs to one of them. Every existing
booking gets one item copied from its own service columns, and its add-ons point at that item.

Backfilled unit price: (subtotal_paise - its add-on lines) / quantity. Bookings written so far always priced the
subtotal as unit price x quantity + add-on lines, so this divides exactly; were it ever not to, the integer
quotient is kept and the remainder stays only in the booking's subtotal (the item's line is unit x quantity +
add-ons, so it can never claim more than the booking was priced at).

Revision ID: 9c4e2b7d1a53
Revises: 17259fe1e83b
Create Date: 2026-11-29 18:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "9c4e2b7d1a53"
down_revision: str | Sequence[str] | None = "17259fe1e83b"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

BACKFILL_ITEMS = """
INSERT INTO booking_item (booking_id, service_id, service_name, duration_minutes, unit_price_paise, quantity,
                          quantity_unit, line_paise, answers, sort_order)
SELECT b.id, b.service_id, b.service_name, b.duration_minutes, u.unit, b.quantity, b.quantity_unit,
       u.unit * b.quantity + COALESCE(a.lines, 0), b.answers, 0
FROM booking AS b
LEFT JOIN (SELECT booking_id, SUM(line_paise) AS lines FROM booking_addon GROUP BY booking_id) AS a
       ON a.booking_id = b.id
CROSS JOIN LATERAL (SELECT GREATEST(b.subtotal_paise - COALESCE(a.lines, 0), 0) / b.quantity AS unit) AS u
"""

POINT_ADDONS = """
UPDATE booking_addon AS a SET booking_item_id = i.id FROM booking_item AS i WHERE i.booking_id = a.booking_id
"""


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "booking_item",
        sa.Column("id", sa.UUID(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("booking_id", sa.UUID(), nullable=False),
        sa.Column("service_id", sa.UUID(), nullable=True),
        sa.Column("service_name", sa.String(length=120), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=False),
        sa.Column("unit_price_paise", sa.Integer(), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("quantity_unit", sa.String(length=10), nullable=True),
        sa.Column("line_paise", sa.Integer(), nullable=False),
        sa.Column("answers", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'"), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False),
        sa.CheckConstraint("duration_minutes > 0", name=op.f("ck_booking_item_duration_positive")),
        sa.CheckConstraint("unit_price_paise >= 0", name=op.f("ck_booking_item_unit_price_non_negative")),
        sa.CheckConstraint("quantity >= 1", name=op.f("ck_booking_item_quantity_positive")),
        sa.CheckConstraint("line_paise >= unit_price_paise * quantity", name=op.f("ck_booking_item_line_covers_units")),
        sa.ForeignKeyConstraint(
            ["booking_id"], ["booking.id"], name=op.f("fk_booking_item_booking_id_booking"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["service_id"],
            ["artist_service_item.id"],
            name=op.f("fk_booking_item_service_id_artist_service_item"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_booking_item")),
    )
    op.create_index(op.f("ix_booking_item_booking_id"), "booking_item", ["booking_id"], unique=False)
    op.create_index(op.f("ix_booking_item_service_id"), "booking_item", ["service_id"], unique=False)
    op.add_column("booking_addon", sa.Column("booking_item_id", sa.UUID(), nullable=True))
    op.execute(BACKFILL_ITEMS)
    op.execute(POINT_ADDONS)
    op.alter_column("booking_addon", "booking_item_id", nullable=False)
    op.create_index(op.f("ix_booking_addon_booking_item_id"), "booking_addon", ["booking_item_id"], unique=False)
    op.create_foreign_key(
        op.f("fk_booking_addon_booking_item_id_booking_item"),
        "booking_addon",
        "booking_item",
        ["booking_item_id"],
        ["id"],
        ondelete="CASCADE",
    )


def downgrade() -> None:
    """Downgrade schema."""
    # The booking's own service columns already summarise its items (first item's service, total duration).
    op.drop_constraint(op.f("fk_booking_addon_booking_item_id_booking_item"), "booking_addon", type_="foreignkey")
    op.drop_index(op.f("ix_booking_addon_booking_item_id"), table_name="booking_addon")
    op.drop_column("booking_addon", "booking_item_id")
    op.drop_index(op.f("ix_booking_item_service_id"), table_name="booking_item")
    op.drop_index(op.f("ix_booking_item_booking_id"), table_name="booking_item")
    op.drop_table("booking_item")

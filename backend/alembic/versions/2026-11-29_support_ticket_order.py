"""support_ticket_order

Revision ID: 864ab71351d3
Revises: 6a1d4e8b2c7f
Create Date: 2026-11-29 14:11:19.301662

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "864ab71351d3"
down_revision: str | Sequence[str] | None = "6a1d4e8b2c7f"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column("support_ticket", sa.Column("order_id", sa.UUID(), nullable=True))
    op.create_index(op.f("ix_support_ticket_order_id"), "support_ticket", ["order_id"], unique=False)
    op.create_foreign_key(
        op.f("fk_support_ticket_order_id_shop_order"),
        "support_ticket",
        "shop_order",
        ["order_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint(op.f("fk_support_ticket_order_id_shop_order"), "support_ticket", type_="foreignkey")
    op.drop_index(op.f("ix_support_ticket_order_id"), table_name="support_ticket")
    op.drop_column("support_ticket", "order_id")

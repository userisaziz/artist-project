"""service_duration_per_unit

A per-unit service can take its duration once per unit booked (`duration_per_unit`): five people at 30 minutes each
take 150 minutes. Package services never scale. Existing per-unit services counted in people or hours scale; the
rest keep their single duration.

Revision ID: b81f5c3e7a26
Revises: 9c4e2b7d1a53
Create Date: 2026-11-30 10:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b81f5c3e7a26"
down_revision: str | Sequence[str] | None = "9c4e2b7d1a53"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "artist_service_item",
        sa.Column("duration_per_unit", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.execute(
        "UPDATE artist_service_item SET duration_per_unit = true "
        "WHERE pricing_unit = 'per_unit' AND quantity_unit IN ('person', 'hour')"
    )
    op.create_check_constraint(
        op.f("ck_artist_service_item_duration_per_unit_needs_unit"),
        "artist_service_item",
        "pricing_unit = 'per_unit' OR NOT duration_per_unit",
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("ck_artist_service_item_duration_per_unit_needs_unit"), "artist_service_item", type_="check"
    )
    op.drop_column("artist_service_item", "duration_per_unit")

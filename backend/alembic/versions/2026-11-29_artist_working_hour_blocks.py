"""artist_working_hour_blocks

A weekday may have several working blocks: the primary key moves from (artist_id, weekday) to
(artist_id, weekday, open_hour). Blocks on one weekday must not overlap; the service enforces that on save, and
close > open is already checked by ck_artist_working_hour_hours_range.

Revision ID: 17259fe1e83b
Revises: 69cb07344eaf
Create Date: 2026-11-29 14:30:00.000000

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "17259fe1e83b"
down_revision: str | Sequence[str] | None = "69cb07344eaf"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.drop_constraint("pk_artist_working_hour", "artist_working_hour", type_="primary")
    op.create_primary_key("pk_artist_working_hour", "artist_working_hour", ["artist_id", "weekday", "open_hour"])


def downgrade() -> None:
    """Downgrade schema."""
    # Only one block per weekday fits the old key: keep each weekday's earliest block and drop the rest.
    op.execute(
        "DELETE FROM artist_working_hour AS later USING artist_working_hour AS earlier "
        "WHERE later.artist_id = earlier.artist_id AND later.weekday = earlier.weekday "
        "AND later.open_hour > earlier.open_hour"
    )
    op.drop_constraint("pk_artist_working_hour", "artist_working_hour", type_="primary")
    op.create_primary_key("pk_artist_working_hour", "artist_working_hour", ["artist_id", "weekday"])

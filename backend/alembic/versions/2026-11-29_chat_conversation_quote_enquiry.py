"""chat_conversation_quote_enquiry

Revision ID: 69cb07344eaf
Revises: 864ab71351d3
Create Date: 2026-11-29 14:19:18.842488

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "69cb07344eaf"
down_revision: str | Sequence[str] | None = "864ab71351d3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column("chat_conversation", sa.Column("quote_enquiry_id", sa.UUID(), nullable=True))
    op.create_index(
        op.f("ix_chat_conversation_quote_enquiry_id"), "chat_conversation", ["quote_enquiry_id"], unique=False
    )
    op.create_foreign_key(
        op.f("fk_chat_conversation_quote_enquiry_id_quote_enquiry"),
        "chat_conversation",
        "quote_enquiry",
        ["quote_enquiry_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint(
        op.f("fk_chat_conversation_quote_enquiry_id_quote_enquiry"), "chat_conversation", type_="foreignkey"
    )
    op.drop_index(op.f("ix_chat_conversation_quote_enquiry_id"), table_name="chat_conversation")
    op.drop_column("chat_conversation", "quote_enquiry_id")

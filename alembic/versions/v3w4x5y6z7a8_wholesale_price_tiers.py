"""wholesale price on menu items + per-user price tier

Revision ID: v3w4x5y6z7a8
Revises: u2v3w4x5y6z7
Create Date: 2026-12-24

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "v3w4x5y6z7a8"
down_revision: Union[str, None] = "u2v3w4x5y6z7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "menu_items",
        sa.Column("wholesale_price", sa.Numeric(precision=10, scale=2), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("price_tier", sa.String(length=20), server_default="retail", nullable=False),
    )


def downgrade() -> None:
    op.drop_column("users", "price_tier")
    op.drop_column("menu_items", "wholesale_price")

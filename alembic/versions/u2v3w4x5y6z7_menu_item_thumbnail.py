"""menu item thumbnail image (small, stored in DB)

Revision ID: u2v3w4x5y6z7
Revises: t1u2v3w4x5y6
Create Date: 2026-12-24

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "u2v3w4x5y6z7"
down_revision: Union[str, None] = "t1u2v3w4x5y6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("menu_items", sa.Column("image_data", sa.LargeBinary(), nullable=True))
    op.add_column("menu_items", sa.Column("image_mime", sa.String(length=20), nullable=True))
    op.add_column(
        "menu_items",
        sa.Column("image_updated_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("menu_items", "image_updated_at")
    op.drop_column("menu_items", "image_mime")
    op.drop_column("menu_items", "image_data")

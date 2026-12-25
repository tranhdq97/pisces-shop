"""link orders to payments, refunds, and integrity constraints

Revision ID: w4x5y6z7a8b9
Revises: v3w4x5y6z7a8
Create Date: 2026-12-24

"""
from collections.abc import Sequence
from decimal import ROUND_HALF_UP, Decimal

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "w4x5y6z7a8b9"
down_revision: str | None = "v3w4x5y6z7a8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CENT = Decimal("0.01")

# Each of these duplicates the primary-key index of its table.
DUPLICATE_ID_INDEXES = (
    "categories", "cost_templates", "menu_items", "monthly_cost_entries", "orders",
    "payroll_adjustments", "payroll_month_settings", "payroll_records", "payroll_role_defaults",
    "recipe_items", "recipe_steps", "role_permissions", "roles", "shop_settings", "sop_categories",
    "sop_completions", "sop_tasks", "staff_profiles", "stock_entries", "stock_items", "suppliers",
    "tables", "users", "work_entries",
)

# Declared on the model but never created by an earlier migration.
VIOLATION_INDEXED_COLUMNS = ("task_id", "reported_by", "subject_user_id")


def upgrade() -> None:
    _require_single_open_shift()

    op.add_column("payments", sa.Column("kind", sa.String(10), server_default="sale", nullable=False))
    op.add_column("payments", sa.Column("refund_of_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_foreign_key(
        "payments_refund_of_id_fkey", "payments", "payments", ["refund_of_id"], ["id"], ondelete="RESTRICT"
    )
    op.create_index("ix_payments_refund_of_id", "payments", ["refund_of_id"])
    op.create_index("ix_payments_created_at", "payments", ["created_at"])

    op.add_column("orders", sa.Column("payment_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column("orders", sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("orders", sa.Column("paid_amount", sa.Numeric(14, 2), nullable=True))
    op.create_foreign_key(
        "orders_payment_id_fkey", "orders", "payments", ["payment_id"], ["id"], ondelete="RESTRICT"
    )
    _backfill_paid_orders()
    op.create_index("ix_orders_payment_id", "orders", ["payment_id"])
    op.create_index("ix_orders_created_at", "orders", ["created_at"])
    op.create_index("ix_orders_paid_at", "orders", ["paid_at"])

    op.create_index(
        "uq_cashier_shifts_one_open",
        "cashier_shifts",
        ["status"],
        unique=True,
        postgresql_where=sa.text("status = 'open'"),
    )

    op.execute(
        """
        DELETE FROM sop_completions extra USING sop_completions kept
        WHERE extra.task_id = kept.task_id
          AND extra.completed_by = kept.completed_by
          AND extra.completion_date = kept.completion_date
          AND (extra.created_at, extra.id) > (kept.created_at, kept.id)
        """
    )
    op.create_unique_constraint(
        "uq_sop_completion_per_day", "sop_completions", ["task_id", "completed_by", "completion_date"]
    )

    for column in VIOLATION_INDEXED_COLUMNS:
        op.create_index(f"ix_sop_violation_reports_{column}", "sop_violation_reports", [column])

    op.add_column("payroll_records", sa.Column("breakdown_snapshot", postgresql.JSONB(), nullable=True))

    for table in DUPLICATE_ID_INDEXES:
        op.execute(f"DROP INDEX IF EXISTS ix_{table}_id")


def downgrade() -> None:
    # The old schema has no notion of a refund: negative rows would read as broken sales.
    refunds = op.get_bind().scalar(sa.text("SELECT count(*) FROM payments WHERE kind = 'refund'"))
    if refunds:
        raise RuntimeError(f"Cannot downgrade: {refunds} refund(s) recorded that the old schema cannot store.")

    for table in DUPLICATE_ID_INDEXES:
        op.create_index(f"ix_{table}_id", table, ["id"])
    op.drop_column("payroll_records", "breakdown_snapshot")
    for column in VIOLATION_INDEXED_COLUMNS:
        op.drop_index(f"ix_sop_violation_reports_{column}", table_name="sop_violation_reports")
    op.drop_constraint("uq_sop_completion_per_day", "sop_completions", type_="unique")
    op.drop_index("uq_cashier_shifts_one_open", table_name="cashier_shifts")
    op.drop_index("ix_orders_paid_at", table_name="orders")
    op.drop_index("ix_orders_created_at", table_name="orders")
    op.drop_column("orders", "paid_amount")
    op.drop_column("orders", "paid_at")
    op.drop_column("orders", "payment_id")
    op.drop_index("ix_payments_created_at", table_name="payments")
    op.drop_column("payments", "refund_of_id")
    op.drop_column("payments", "kind")


def _require_single_open_shift() -> None:
    open_shifts = op.get_bind().scalar(
        sa.text("SELECT count(*) FROM cashier_shifts WHERE status = 'open'")
    )
    if open_shifts > 1:
        raise RuntimeError(
            f"{open_shifts} cashier shifts are open. Close all but one, then run the migration again."
        )


def _backfill_paid_orders() -> None:
    """Completed orders get their share of the payment that covered them.

    Orders completed without a payment (before the cashier module existed) count at their own
    total on the day they were last updated, which is how the dashboard treated them.
    """
    conn = op.get_bind()
    orders = {
        str(row.id): row
        for row in conn.execute(
            sa.text(
                "SELECT id, details, discount_type, discount_value, updated_at "
                "FROM orders WHERE status = 'completed'"
            )
        )
    }
    update = sa.text(
        "UPDATE orders SET payment_id = :payment_id, paid_at = :paid_at, paid_amount = :paid_amount "
        "WHERE id = :id"
    )

    payments = conn.execute(
        sa.text("SELECT id, order_ids, total_amount, created_at FROM payments ORDER BY created_at")
    ).all()
    for payment in payments:
        covered = [orders.pop(order_id) for order_id in payment.order_ids if order_id in orders]
        if not covered:
            continue
        nets = [_order_total(order) for order in covered]
        whole = sum(nets)
        shares = [
            (net * payment.total_amount / whole).quantize(CENT) if whole else Decimal(0) for net in nets[:-1]
        ]
        shares.append(payment.total_amount - sum(shares))
        for order, share in zip(covered, shares, strict=True):
            conn.execute(
                update,
                {"id": order.id, "payment_id": payment.id, "paid_at": payment.created_at, "paid_amount": share},
            )

    for order in orders.values():
        conn.execute(
            update,
            {
                "id": order.id,
                "payment_id": None,
                "paid_at": order.updated_at,
                "paid_amount": _order_total(order).quantize(CENT),
            },
        )


def _order_total(order) -> Decimal:
    subtotal = sum((Decimal(str(line["subtotal"])) for line in order.details), Decimal(0))
    if not order.discount_type or order.discount_value is None:
        return subtotal
    if order.discount_type == "percent":
        discount = (subtotal * min(order.discount_value, Decimal(100)) / 100).quantize(CENT, ROUND_HALF_UP)
    else:
        discount = min(order.discount_value, subtotal)
    return subtotal - discount

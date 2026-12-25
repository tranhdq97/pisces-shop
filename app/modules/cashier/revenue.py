"""Single source of truth for revenue: money collected, minus money refunded."""

from collections import defaultdict
from datetime import date
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.shop_time import local_day, within_days
from app.modules.cashier.models import Payment, PaymentKind
from app.modules.orders.models import Order


async def revenue_by_day(db: AsyncSession, date_from: date, date_to: date) -> dict[date, Decimal]:
    """Net revenue per shop-local day.

    A sale counts on the day it was paid, after order and bill discounts. A refund counts
    on the day it was given back, so past days never change.
    """
    totals: dict[date, Decimal] = defaultdict(Decimal)

    paid_day = local_day(Order.paid_at)
    sales = await db.execute(
        select(paid_day.label("day"), func.sum(Order.paid_amount).label("amount"))
        .where(*within_days(Order.paid_at, date_from, date_to))
        .group_by(paid_day)
    )
    refund_day = local_day(Payment.created_at)
    refunds = await db.execute(
        select(refund_day.label("day"), func.sum(Payment.total_amount).label("amount"))
        .where(Payment.kind == PaymentKind.REFUND, *within_days(Payment.created_at, date_from, date_to))
        .group_by(refund_day)
    )
    for row in (*sales, *refunds):
        totals[row.day] += row.amount or Decimal("0")
    return dict(totals)

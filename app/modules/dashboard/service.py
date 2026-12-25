from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import Row, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.shop_time import to_shop_time, within_days
from app.modules.auth.models import User
from app.modules.cashier.revenue import revenue_by_day
from app.modules.dashboard.schemas import (
    DailyRevenue,
    DashboardSummary,
    DowRevenue,
    HourlyOrderCount,
    StaffPerformance,
    TableStats,
    TopItem,
    TopItemsByCategory,
)
from app.modules.inventory.models import StockEntry
from app.modules.inventory.reporting import procurement_entry_filter
from app.modules.menu.models import Category, MenuItem
from app.modules.orders.models import Order, OrderStatus
from app.modules.orders.totals import Q2, order_subtotal_from_details
from app.modules.payroll.models import WorkEntry, WorkEntryStatus
from app.modules.tables.models import Table

ZERO = Decimal("0")
# Orders paid within this gap belong to the same bill, hence the same sitting.
SESSION_GAP_SECONDS = 30


@dataclass
class _ItemStats:
    name: str = ""
    qty: int = 0
    revenue: Decimal = ZERO
    cost: Decimal | None = None
    cost_complete: bool = True

    def to_top_item(self, item_id: str) -> TopItem:
        return TopItem(
            item_id=item_id,
            name=self.name,
            total_qty=self.qty,
            total_revenue=self.revenue,
            total_cost=self.cost.quantize(Q2) if self.cost is not None else None,
            cost_complete=self.cost_complete,
        )


@dataclass
class _TableAccumulator:
    revenue: Decimal = ZERO
    orders: int = 0
    session_minutes: list[float] = field(default_factory=list)


class DashboardService:
    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def get_summary(self, date_from: date, date_to: date) -> DashboardSummary:
        # Volume counts orders opened in the range; money counts orders paid in the range.
        opened = await self._opened_orders(date_from, date_to)
        paid = await self._paid_orders(date_from, date_to)
        items = _item_stats(paid)
        items_by_qty = sorted(items, key=lambda item_id: items[item_id].qty, reverse=True)
        tables = _table_stats(paid)
        session_minutes = [m for t in tables.values() for m in t.session_minutes]

        daily = await revenue_by_day(self._db, date_from, date_to)
        total_revenue = sum(daily.values(), start=ZERO)
        by_weekday: dict[int, Decimal] = defaultdict(Decimal)
        for day, amount in daily.items():
            by_weekday[day.weekday()] += amount

        by_hour: dict[int, int] = defaultdict(int)
        for order in paid:
            by_hour[to_shop_time(order.created_at).hour] += 1

        total_orders = sum(row.orders for row in opened)
        cancelled = sum(row.orders for row in opened if row.status == OrderStatus.CANCELLED)
        paid_total = sum((order.paid_amount for order in paid), start=ZERO)
        inventory_cost = await self._inventory_cost(date_from, date_to)

        return DashboardSummary(
            date_from=date_from,
            date_to=date_to,
            total_orders=total_orders,
            completed_orders=len(paid),
            cancelled_orders=cancelled,
            total_revenue=total_revenue.quantize(Q2),
            average_order_value=(paid_total / len(paid) if paid else ZERO).quantize(Q2),
            inventory_cost=inventory_cost.quantize(Q2),
            cancellation_rate=round(cancelled / total_orders * 100, 1) if total_orders else 0.0,
            food_cost_ratio=(
                round(float(inventory_cost / total_revenue * 100), 1) if total_revenue > 0 else 0.0
            ),
            avg_items_per_order=(
                round(sum(i.qty for i in items.values()) / len(paid), 1) if paid else 0.0
            ),
            avg_table_session_minutes=_average(session_minutes),
            top_items=[items[item_id].to_top_item(item_id) for item_id in items_by_qty[:10]],
            top_items_by_category=await self._items_by_category(items, items_by_qty),
            orders_by_hour=[
                HourlyOrderCount(hour=hour, order_count=count)
                for hour, count in sorted(by_hour.items())
            ],
            daily_revenue=[
                DailyRevenue(date=day, revenue=amount.quantize(Q2))
                for day, amount in sorted(daily.items())
            ],
            top_tables=await self._top_tables(tables),
            revenue_by_dow=[
                DowRevenue(dow=weekday, revenue=amount.quantize(Q2))
                for weekday, amount in sorted(by_weekday.items())
            ],
            staff_performance=await self._staff_performance(opened, paid, date_from, date_to),
        )

    # ── Queries ───────────────────────────────────────────────────────────────

    async def _opened_orders(self, date_from: date, date_to: date) -> Sequence[Row]:
        result = await self._db.execute(
            select(Order.status, Order.created_by_id, func.count(Order.id).label("orders"))
            .where(*within_days(Order.created_at, date_from, date_to))
            .group_by(Order.status, Order.created_by_id)
        )
        return result.all()

    async def _paid_orders(self, date_from: date, date_to: date) -> Sequence[Row]:
        result = await self._db.execute(
            select(
                Order.table_id,
                Order.details,
                Order.created_by_id,
                Order.created_at,
                Order.paid_at,
                func.coalesce(Order.paid_amount, 0).label("paid_amount"),
            ).where(
                Order.status == OrderStatus.COMPLETED,
                *within_days(Order.paid_at, date_from, date_to),
            )
        )
        return result.all()

    async def _inventory_cost(self, date_from: date, date_to: date) -> Decimal:
        """Manual warehouse intake and adjustments only, not stock held by orders."""
        result = await self._db.execute(
            select(func.sum(StockEntry.total_cost)).where(
                StockEntry.total_cost.isnot(None),
                procurement_entry_filter(),
                *within_days(StockEntry.created_at, date_from, date_to),
            )
        )
        return Decimal(str(result.scalar() or 0))

    async def _items_by_category(
        self, items: dict[str, _ItemStats], items_by_qty: list[str]
    ) -> list[TopItemsByCategory]:
        ids = _parse_uuids(items)
        if not ids:
            return []
        rows = await self._db.execute(
            select(MenuItem.id, Category.id.label("category_id"), Category.name.label("category_name"))
            .join(Category, MenuItem.category_id == Category.id)
            .where(MenuItem.id.in_(ids))
        )
        category_of = {str(row.id): (str(row.category_id), row.category_name) for row in rows}

        grouped: dict[str, TopItemsByCategory] = {}
        for item_id in items_by_qty:
            category_id, category_name = category_of.get(item_id, ("other", "Other"))
            group = grouped.setdefault(
                category_id,
                TopItemsByCategory(category_id=category_id, category_name=category_name, items=[]),
            )
            group.items.append(items[item_id].to_top_item(item_id))
        return sorted(grouped.values(), key=lambda g: sum(i.total_qty for i in g.items), reverse=True)

    async def _top_tables(self, tables: dict[UUID, _TableAccumulator]) -> list[TableStats]:
        best = sorted(tables, key=lambda table_id: tables[table_id].revenue, reverse=True)[:10]
        if not best:
            return []
        rows = await self._db.execute(select(Table.id, Table.name).where(Table.id.in_(best)))
        names = {row.id: row.name for row in rows}
        return [
            TableStats(
                table_id=str(table_id),
                table_name=names.get(table_id, str(table_id)),
                revenue=tables[table_id].revenue.quantize(Q2),
                order_count=tables[table_id].orders,
                total_sessions=len(tables[table_id].session_minutes),
                avg_session_minutes=_average(tables[table_id].session_minutes),
            )
            for table_id in best
        ]

    async def _staff_performance(
        self, opened: Sequence[Row], paid: Sequence[Row], date_from: date, date_to: date
    ) -> list[StaffPerformance]:
        orders_taken: dict[UUID, int] = defaultdict(int)
        for row in opened:
            if row.created_by_id:
                orders_taken[row.created_by_id] += row.orders
        revenue: dict[UUID, Decimal] = defaultdict(Decimal)
        for order in paid:
            if order.created_by_id:
                revenue[order.created_by_id] += order.paid_amount

        hours_rows = await self._db.execute(
            select(WorkEntry.user_id, func.sum(WorkEntry.hours_worked).label("hours"))
            .where(
                WorkEntry.status == WorkEntryStatus.APPROVED,
                WorkEntry.work_date >= date_from,
                WorkEntry.work_date <= date_to,
                WorkEntry.hours_worked.isnot(None),
            )
            .group_by(WorkEntry.user_id)
        )
        hours = {row.user_id: float(row.hours) for row in hours_rows}

        # `revenue` can include people whose order was opened before the range but paid inside it.
        staff_ids = set(orders_taken) | set(hours) | set(revenue)
        if not staff_ids:
            return []
        users = await self._db.execute(
            select(User.id, User.full_name, User.role).where(User.id.in_(staff_ids))
        )
        return sorted(
            [
                StaffPerformance(
                    user_id=str(user.id),
                    full_name=user.full_name,
                    role=user.role,
                    hours_worked=round(hours.get(user.id, 0.0), 1),
                    orders_taken=orders_taken.get(user.id, 0),
                    revenue_handled=revenue.get(user.id, ZERO).quantize(Q2),
                )
                for user in users
            ],
            key=lambda row: row.revenue_handled,
            reverse=True,
        )


# ── Pure aggregation ──────────────────────────────────────────────────────────


def _average(values: list[float]) -> float:
    return round(sum(values) / len(values), 1) if values else 0.0


def _parse_uuids(values) -> list[UUID]:
    parsed = []
    for value in values:
        try:
            parsed.append(UUID(value))
        except ValueError:
            continue
    return parsed


def _item_stats(orders: Sequence[Row]) -> dict[str, _ItemStats]:
    """Quantity, revenue and cost per dish. Discounts are spread over an order's lines by value."""
    stats: dict[str, _ItemStats] = defaultdict(_ItemStats)
    for order in orders:
        subtotal = order_subtotal_from_details(order.details)
        for line in order.details:
            item = stats[str(line.get("item_id", ""))]
            qty = line.get("qty", 0)
            item.name = line.get("name", "")
            item.qty += qty
            if subtotal > 0:
                item.revenue += Decimal(str(line["subtotal"])) / subtotal * order.paid_amount
            unit_cost = line.get("unit_cost")
            if unit_cost is None:
                item.cost_complete = False
            else:
                item.cost = (item.cost or ZERO) + Decimal(str(unit_cost)) * qty
    return stats


def _table_stats(orders: Sequence[Row]) -> dict[UUID, _TableAccumulator]:
    """Revenue, order count and sitting lengths per table."""
    by_table: dict[UUID, list[Row]] = defaultdict(list)
    for order in orders:
        if order.table_id:
            by_table[order.table_id].append(order)

    stats: dict[UUID, _TableAccumulator] = {}
    for table_id, table_orders in by_table.items():
        table_orders.sort(key=lambda o: o.paid_at)
        stats[table_id] = _TableAccumulator(
            revenue=sum((o.paid_amount for o in table_orders), start=ZERO),
            orders=len(table_orders),
            session_minutes=_session_minutes(table_orders),
        )
    return stats


def _session_minutes(orders: list[Row]) -> list[float]:
    """Minutes from the first order to payment, for each sitting. `orders` sorted by paid_at."""
    minutes: list[float] = []
    opened: datetime | None = None
    paid: datetime | None = None

    def close_session() -> None:
        if opened is not None and paid is not None and paid > opened:
            minutes.append((paid - opened).total_seconds() / 60)

    for order in orders:
        if paid is None or (order.paid_at - paid).total_seconds() > SESSION_GAP_SECONDS:
            close_session()
            opened = order.created_at
        else:
            opened = min(opened, order.created_at)
        paid = order.paid_at
    close_session()
    return minutes

import uuid
from datetime import UTC, date, datetime
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppException
from app.core.request_context import get_request_user_id
from app.core.shop_time import within_days
from app.modules.auth.models import User
from app.modules.cashier.models import (
    CashierShift,
    CashierShiftStatus,
    Payment,
    PaymentKind,
    PaymentMethod,
)
from app.modules.cashier.payment_amounts import resolve_payment_amounts
from app.modules.cashier.schemas import ShiftClose, ShiftOpen, ShiftSummary
from app.modules.orders.models import Order
from app.modules.orders.totals import (
    Q2,
    order_discount_amount,
    order_subtotal_from_details,
    order_total,
    validate_stored_discount,
)


def _order_net(order: Order) -> Decimal:
    return order_total(
        order_subtotal_from_details(order.details), order.discount_type, order.discount_value
    )


def _bill_totals(
    orders: list[Order], discount_type: str | None, discount_value: Decimal | None
) -> tuple[Decimal, Decimal, Decimal]:
    """(subtotal after order discounts, bill discount, amount to collect)."""
    subtotal = sum((_order_net(o) for o in orders), start=Decimal("0"))
    discount = order_discount_amount(subtotal, discount_type, discount_value)
    return subtotal, discount, (subtotal - discount).quantize(Q2)


def _ratio(part: Decimal, amount: Decimal, whole: Decimal) -> Decimal:
    return (part * amount / whole).quantize(Q2) if whole else Decimal("0")


def _allocate(total: Decimal, orders: list[Order]) -> list[Decimal]:
    """Split a bill total across its orders by net value; the last one absorbs rounding."""
    nets = [_order_net(o) for o in orders]
    whole = sum(nets, start=Decimal("0"))
    shares = [_ratio(net, total, whole) for net in nets[:-1]]
    return [*shares, total - sum(shares, start=Decimal("0"))]


class CashierService:
    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def get_open_shift(self) -> CashierShift | None:
        result = await self._db.execute(
            select(CashierShift).where(CashierShift.status == CashierShiftStatus.OPEN)
        )
        return result.scalar_one_or_none()

    async def require_open_shift(self, *, closing: bool = False) -> CashierShift:
        """Open shift, locked until commit: payments share the lock, closing takes it exclusively."""
        result = await self._db.execute(
            select(CashierShift)
            .where(CashierShift.status == CashierShiftStatus.OPEN)
            .with_for_update(read=not closing)
            .execution_options(populate_existing=True)
        )
        shift = result.scalar_one_or_none()
        if shift is None:
            raise AppException(
                status_code=409,
                detail="No open cashier shift. Open a shift before taking payments.",
                code="no_open_shift",
            )
        return shift

    async def open_shift(self, payload: ShiftOpen) -> CashierShift:
        already_open = AppException(
            status_code=409,
            detail="A cashier shift is already open.",
            code="shift_already_open",
        )
        if await self.get_open_shift() is not None:
            raise already_open
        shift = CashierShift(
            status=CashierShiftStatus.OPEN,
            opening_cash=payload.opening_cash,
            opening_transfer=payload.opening_transfer,
        )
        try:
            async with self._db.begin_nested():
                self._db.add(shift)
        except IntegrityError as err:  # two people pressed "open" at the same time
            raise already_open from err
        await self._db.refresh(shift)
        return shift

    async def close_shift(self, payload: ShiftClose) -> CashierShift:
        shift = await self.require_open_shift(closing=True)
        payments = await self.list_shift_payments(shift.id)
        summary = self.build_summary(shift, payments)
        shift.status = CashierShiftStatus.CLOSED
        shift.close_notes = payload.close_notes
        shift.closed_at = datetime.now(UTC)
        shift.closed_by_id = get_request_user_id()
        shift.closing_snapshot = summary.model_dump(mode="json")
        await self._db.flush()
        await self._db.refresh(shift)
        return shift

    async def get_shift(self, shift_id: uuid.UUID) -> CashierShift:
        result = await self._db.execute(select(CashierShift).where(CashierShift.id == shift_id))
        shift = result.scalar_one_or_none()
        if shift is None:
            raise AppException(status_code=404, detail="Shift not found.", code="shift_not_found")
        return shift

    async def user_names(self, user_ids: set[uuid.UUID]) -> dict[uuid.UUID, str]:
        if not user_ids:
            return {}
        result = await self._db.execute(
            select(User.id, User.full_name).where(User.id.in_(user_ids))
        )
        return {row.id: row.full_name for row in result.all()}

    def summary_from_shift(self, shift: CashierShift, payments: list[Payment]) -> ShiftSummary:
        if shift.closing_snapshot:
            return ShiftSummary.model_validate(shift.closing_snapshot)
        return self.build_summary(shift, payments)

    async def _payments_grouped(self, shift_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[Payment]]:
        if not shift_ids:
            return {}
        result = await self._db.execute(
            select(Payment)
            .where(Payment.shift_id.in_(shift_ids))
            .order_by(Payment.created_at.desc())
        )
        grouped: dict[uuid.UUID, list[Payment]] = {}
        for p in result.scalars().all():
            grouped.setdefault(p.shift_id, []).append(p)
        return grouped

    def _shift_list_filters(
        self,
        *,
        date_from: date | None,
        date_to: date | None,
        status: CashierShiftStatus | None,
    ) -> list:
        event_at = func.coalesce(CashierShift.closed_at, CashierShift.created_at)
        filters = []
        if status is not None:
            filters.append(CashierShift.status == status.value)
        filters.extend(within_days(event_at, date_from, date_to))
        return filters, event_at

    async def list_shifts(
        self,
        *,
        date_from: date | None = None,
        date_to: date | None = None,
        status: CashierShiftStatus | None = None,
        skip: int = 0,
        limit: int = 30,
    ) -> tuple[int, list[tuple[CashierShift, ShiftSummary, dict[uuid.UUID, str]]]]:
        filters, event_at = self._shift_list_filters(
            date_from=date_from, date_to=date_to, status=status
        )

        count_stmt = select(func.count(CashierShift.id))
        if filters:
            count_stmt = count_stmt.where(*filters)
        count_q = await self._db.execute(count_stmt)
        total = int(count_q.scalar_one())

        rows_stmt = select(CashierShift)
        if filters:
            rows_stmt = rows_stmt.where(*filters)
        rows_q = await self._db.execute(
            rows_stmt.order_by(event_at.desc()).offset(skip).limit(limit)
        )
        shifts = list(rows_q.scalars().all())
        if not shifts:
            return total, []

        payments_map = await self._payments_grouped([s.id for s in shifts])
        user_ids: set[uuid.UUID] = set()
        for s in shifts:
            if s.created_by_id:
                user_ids.add(s.created_by_id)
            if s.closed_by_id:
                user_ids.add(s.closed_by_id)
        names = await self.user_names(user_ids)

        items: list[tuple[CashierShift, ShiftSummary, dict[uuid.UUID, str]]] = []
        for s in shifts:
            summary = self.summary_from_shift(s, payments_map.get(s.id, []))
            items.append((s, summary, names))
        return total, items

    async def list_shift_payments(self, shift_id: uuid.UUID) -> list[Payment]:
        result = await self._db.execute(
            select(Payment)
            .where(Payment.shift_id == shift_id)
            .order_by(Payment.created_at.desc())
        )
        return list(result.scalars().all())

    def build_summary(self, shift: CashierShift, payments: list[Payment]) -> ShiftSummary:
        sales = [p for p in payments if p.kind != PaymentKind.REFUND]
        refunds = [p for p in payments if p.kind == PaymentKind.REFUND]
        cash_sales = sum((p.cash_amount for p in sales), start=Decimal("0"))
        transfer_sales = sum((p.transfer_amount for p in sales), start=Decimal("0"))
        cash_refunded = -sum((p.cash_amount for p in refunds), start=Decimal("0"))
        transfer_refunded = -sum((p.transfer_amount for p in refunds), start=Decimal("0"))
        return ShiftSummary(
            opening_cash=shift.opening_cash,
            opening_transfer=shift.opening_transfer,
            cash_from_sales=cash_sales,
            transfer_from_sales=transfer_sales,
            expected_cash=shift.opening_cash + cash_sales - cash_refunded,
            expected_transfer=shift.opening_transfer + transfer_sales - transfer_refunded,
            payment_count=len(sales),
            cash_refunded=cash_refunded,
            transfer_refunded=transfer_refunded,
            refund_count=len(refunds),
        )

    async def get_payment(self, payment_id: uuid.UUID, *, lock: bool = False) -> Payment:
        query = select(Payment).where(Payment.id == payment_id)
        if lock:
            query = query.with_for_update().execution_options(populate_existing=True)
        result = await self._db.execute(query)
        payment = result.scalar_one_or_none()
        if payment is None:
            raise AppException(status_code=404, detail="Payment not found.", code="payment_not_found")
        return payment

    async def get_payment_for_order(self, order_id: uuid.UUID) -> Payment:
        result = await self._db.execute(
            select(Payment).join(Order, Order.payment_id == Payment.id).where(Order.id == order_id)
        )
        payment = result.scalar_one_or_none()
        if payment is None:
            raise AppException(
                status_code=404,
                detail="No payment recorded for this order.",
                code="order_payment_not_found",
            )
        return payment

    async def _refresh_shift_snapshot(self, shift_id: uuid.UUID) -> None:
        shift = await self.get_shift(shift_id)
        if shift.status != CashierShiftStatus.CLOSED:
            return
        payments = await self.list_shift_payments(shift_id)
        shift.closing_snapshot = self.build_summary(shift, payments).model_dump(mode="json")
        await self._db.flush()

    async def update_payment(
        self,
        payment_id: uuid.UUID,
        *,
        payment_method: str,
        cash_amount: Decimal | None,
    ) -> Payment:
        payment = await self.get_payment(payment_id, lock=True)
        await self._ensure_no_refunds(payment)
        cash, transfer = resolve_payment_amounts(
            payment.total_amount, payment_method, cash_amount
        )
        payment.payment_method = str(payment_method)
        payment.cash_amount = cash
        payment.transfer_amount = transfer
        await self._db.flush()
        await self._refresh_shift_snapshot(payment.shift_id)
        await self._db.refresh(payment)
        return payment

    async def record_payment(
        self,
        *,
        shift: CashierShift,
        orders: list[Order],
        payment_method: str,
        cash_amount: Decimal | None,
        table_id: uuid.UUID | None = None,
        table_name: str | None = None,
        bill_discount_type: str | None = None,
        bill_discount_value: Decimal | float | str | None = None,
        expected_total: Decimal | None = None,
    ) -> Payment:
        """Record a checkout and mark every order on it as paid.

        `expected_total` is what the cashier saw on screen: refuse to collect anything else.
        """
        extra_dtype, extra_dval = validate_stored_discount(bill_discount_type, bill_discount_value)
        subtotal, discount_amt, total = _bill_totals(orders, extra_dtype, extra_dval)
        if expected_total is not None and abs(total - expected_total) >= 1:
            raise AppException(
                status_code=409,
                detail="The bill changed while it was open. Check the new total before taking payment.",
                code="bill_changed",
            )
        cash, transfer = resolve_payment_amounts(total, payment_method, cash_amount)

        payment = Payment(
            kind=PaymentKind.SALE,
            shift_id=shift.id,
            table_id=table_id,
            table_name=table_name,
            order_ids=[str(o.id) for o in orders],
            subtotal=subtotal,
            discount_type=extra_dtype,
            discount_value=extra_dval,
            discount_amount=discount_amt,
            total_amount=total,
            payment_method=str(payment_method),
            cash_amount=cash,
            transfer_amount=transfer,
        )
        self._db.add(payment)
        await self._db.flush()
        await self._db.refresh(payment)

        for order, share in zip(orders, _allocate(total, orders), strict=True):
            order.payment_id = payment.id
            order.paid_at = payment.created_at
            order.paid_amount = share
        await self._db.flush()
        return payment

    async def refund_order(self, order: Order) -> Payment | None:
        """Give back what was collected for one order, in the currently open shift.

        The original payment stays untouched. Orders completed before payments were
        recorded have nothing to refund; they simply stop counting as revenue.
        """
        if order.payment_id is None:
            order.paid_at = None
            order.paid_amount = None
            return None
        amount = order.paid_amount or Decimal("0")
        if amount <= 0:
            return None

        shift = await self.require_open_shift()
        payment = await self.get_payment(order.payment_id, lock=True)
        refunds = await self._refunds_of(payment.id)
        cash_left = payment.cash_amount + sum((r.cash_amount for r in refunds), start=Decimal("0"))
        total_left = payment.total_amount + sum((r.total_amount for r in refunds), start=Decimal("0"))

        # Same cash/transfer mix as the sale; the last refund takes whatever is left.
        if amount >= total_left:
            cash = cash_left
        else:
            cash = min(_ratio(payment.cash_amount, amount, payment.total_amount), cash_left)
        refund = Payment(
            kind=PaymentKind.REFUND,
            refund_of_id=payment.id,
            shift_id=shift.id,
            table_id=payment.table_id,
            table_name=payment.table_name,
            order_ids=[str(order.id)],
            subtotal=-amount,
            discount_amount=Decimal("0"),
            total_amount=-amount,
            payment_method=payment.payment_method,
            cash_amount=-cash,
            transfer_amount=-(amount - cash),
        )
        self._db.add(refund)
        await self._db.flush()
        return refund

    async def reprice_after_discount_change(self, order: Order) -> None:
        """Keep the recorded payment in line with an edited discount on a paid order."""
        if order.payment_id is None:
            order.paid_amount = _order_net(order)
            return

        payment = await self.get_payment(order.payment_id, lock=True)
        await self._ensure_no_refunds(payment)
        result = await self._db.execute(
            select(Order).where(Order.payment_id == payment.id).order_by(Order.id).with_for_update()
        )
        orders = list(result.scalars().all())
        subtotal, discount_amt, total = _bill_totals(
            orders, payment.discount_type, payment.discount_value
        )
        if payment.payment_method == PaymentMethod.MIXED:
            cash = _ratio(payment.cash_amount, total, payment.total_amount)  # keep the proportions
        else:
            cash, _ = resolve_payment_amounts(total, payment.payment_method, None)
        payment.subtotal = subtotal
        payment.discount_amount = discount_amt
        payment.cash_amount = cash
        payment.transfer_amount = total - cash
        payment.total_amount = total
        for paid_order, share in zip(orders, _allocate(total, orders), strict=True):
            paid_order.paid_amount = share
        await self._db.flush()
        await self._refresh_shift_snapshot(payment.shift_id)

    async def _refunds_of(self, payment_id: uuid.UUID) -> list[Payment]:
        result = await self._db.execute(select(Payment).where(Payment.refund_of_id == payment_id))
        return list(result.scalars().all())

    async def _ensure_no_refunds(self, payment: Payment) -> None:
        if payment.kind == PaymentKind.REFUND or await self._refunds_of(payment.id):
            raise AppException(
                status_code=409,
                detail="A payment that has been refunded can no longer be edited.",
                code="payment_has_refunds",
            )

import uuid
from datetime import date

from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from sqlalchemy.orm.attributes import flag_modified

from app.core.enums import PriceTier, UserRole
from app.core.exceptions import AppException
from app.core.shop_time import within_days
from app.modules.auth.models import User
from app.modules.cashier.service import CashierService
from app.modules.inventory.reporting import SYSTEM_STOCK_ACTOR
from app.modules.inventory.service import InventoryService
from app.modules.menu.models import MenuItem
from app.modules.orders.ingredients import (
    build_adjustment_snapshot,
    build_resolved_ingredients_snapshot,
    ingredient_demand_from_detail,
    resolve_effective_quantities,
)
from app.modules.orders.models import ORDER_TRANSITIONS, Order, OrderFlow, OrderStatus
from app.modules.orders.schemas import (
    OrderCreate,
    OrderItemSchema,
    OrderPay,
    OrderServeItem,
    OrderUpdateDiscount,
    OrderUpdateItems,
    OrderUpdateStatus,
)
from app.modules.orders.shop_settings_service import ShopSettingsService
from app.modules.orders.totals import validate_stored_discount
from app.modules.recipes.availability import plan_order_lines_demand, raise_insufficient_ingredients
from app.modules.recipes.models import RecipeItem
from app.modules.recipes.service import recipe_unit_costs
from app.modules.recipes.substitutes import (
    load_recipe_lines_by_item,
    load_stock_balances,
    partition_recipe_for_availability,
    simulate_line_demand,
)
from app.modules.tables.models import Table


def _order_read() -> tuple:
    """Relationships an order response needs (built lazily, once all models are registered)."""
    return selectinload(Order.table), selectinload(Order.created_by)


def _order_inventory_note(order_id: uuid.UUID, action: str) -> str:
    return f"{action} #{str(order_id)[:8]}"


def resolve_price_tier(requested: PriceTier | None, seller: User | None) -> PriceTier:
    """Wholesale is allowed for wholesale-tier users and superadmins; default is the seller's tier."""
    seller_tier = PriceTier(seller.price_tier) if seller is not None else PriceTier.RETAIL
    if requested is None:
        return seller_tier
    if requested == PriceTier.WHOLESALE:
        allowed = seller is not None and (
            seller_tier == PriceTier.WHOLESALE or seller.role == UserRole.SUPERADMIN
        )
        if not allowed:
            raise AppException(
                status_code=403,
                detail="You are not allowed to sell at wholesale prices.",
                code="wholesale_not_allowed",
            )
    return requested


def ensure_paid_order_editable(order: Order, actor: User | None) -> None:
    """Paid (completed) orders can only be edited by a superadmin."""
    if order.status == OrderStatus.COMPLETED and (
        actor is None or actor.role != UserRole.SUPERADMIN
    ):
        raise AppException(
            status_code=403,
            detail="Only a superadmin can edit a paid order.",
            code="paid_order_superadmin_only",
        )


def _carry_over_served(old: list[dict], new: list[dict]) -> None:
    """Dishes already brought to the table stay served when the rest of the order is edited."""
    served_qty: dict[str, int] = {}
    served_by: dict[str, str | None] = {}
    for line in old:
        if line.get("served_qty"):
            served_qty[line["item_id"]] = served_qty.get(line["item_id"], 0) + line["served_qty"]
            served_by[line["item_id"]] = line.get("served_by")
    for line in new:
        # The same dish can sit on several lines, so hand the served portions out in turn.
        portions = min(served_qty.get(line["item_id"], 0), line["qty"])
        if portions:
            line["served_qty"] = portions
            line["served_by"] = served_by[line["item_id"]]
            served_qty[line["item_id"]] -= portions


class OrderService:
    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def _lock_details(
        self,
        items: list[OrderItemSchema],
        *,
        locale: str = "en",
        price_tier: PriceTier = PriceTier.RETAIL,
    ) -> list[dict]:
        """Validate items against menu and stock, then lock price (per tier) and recipe cost."""
        item_ids = list(dict.fromkeys(item_req.item_id for item_req in items))
        menu_rows = await self._db.execute(
            select(MenuItem).where(MenuItem.id.in_(item_ids), MenuItem.is_available.is_(True))
        )
        menu_by_id = {menu_item.id: menu_item for menu_item in menu_rows.scalars().all()}
        for item_id in item_ids:
            if item_id not in menu_by_id:
                raise AppException(
                    status_code=422,
                    detail=f"Menu item '{item_id}' is unavailable or does not exist.",
                    code="item_unavailable",
                )

        recipes = await load_recipe_lines_by_item(self._db, item_ids)
        per_line_demand, shortages = await plan_order_lines_demand(
            self._db,
            [(req.item_id, req.qty, req.ingredient_adjustments) for req in items],
            recipes,
        )
        if shortages:
            raise_insufficient_ingredients(shortages, locale=locale)

        unit_costs = await recipe_unit_costs(self._db, item_ids)

        locked: list[dict] = []
        for item_req, line_demand in zip(items, per_line_demand, strict=True):
            menu_item = menu_by_id[item_req.item_id]
            if price_tier == PriceTier.WHOLESALE and menu_item.wholesale_price is not None:
                line_tier = PriceTier.WHOLESALE
                unit_price = float(menu_item.wholesale_price)
            else:
                line_tier = PriceTier.RETAIL
                unit_price = float(menu_item.price)
            recipe_lines = recipes[item_req.item_id]
            effective = resolve_effective_quantities(recipe_lines, item_req.ingredient_adjustments)

            stock_meta = {
                r.stock_item_id: (r.stock_item.name, r.stock_item.unit) for r in recipe_lines
            }

            line: dict = {
                "item_id": str(item_req.item_id),
                "name": menu_item.name,
                "qty": item_req.qty,
                "unit_price": unit_price,
                "subtotal": round(unit_price * item_req.qty, 2),
                "price_tier": line_tier.value,
                "unit_cost": unit_costs.get(item_req.item_id),
                "prep_complexity": menu_item.prep_complexity,
                "prep_minutes": menu_item.prep_minutes,
                "served_qty": 0,
                "served_by": None,
            }
            snapshot = build_adjustment_snapshot(recipe_lines, effective)
            if snapshot:
                line["ingredient_adjustments"] = snapshot
            resolved = build_resolved_ingredients_snapshot(line_demand, stock_meta)
            if resolved:
                line["resolved_ingredients"] = resolved
            locked.append(line)
        return locked

    async def _inventory_apply_for_details(
        self,
        details: list[dict],
        order_id: uuid.UUID,
        *,
        deduct: bool,
    ) -> None:
        """
        deduct=True: remove stock when an order holds ingredients (create / edit increase).
        deduct=False: return stock when releasing an order hold (cancel / edit decrease).
        """
        demands = await self._demand_of_details(details)
        sign = -1 if deduct else 1
        await InventoryService(self._db).apply_moves(
            [
                (stock_item_id, sign * quantity)
                for demand in demands
                for stock_item_id, quantity in demand.items()
                if quantity > 1e-12
            ],
            note=_order_inventory_note(order_id, "Order reserve" if deduct else "Order restore"),
            created_by=SYSTEM_STOCK_ACTOR,
        )

    async def _demand_of_details(self, details: list[dict]) -> list[dict[uuid.UUID, float]]:
        """Ingredients held by each order line.

        Lines normally store what they reserved; older ones are worked out from today's recipe.
        """
        stored = [
            ingredient_demand_from_detail(line, ordered_qty=int(line["qty"])) for line in details
        ]
        legacy_ids = {
            uuid.UUID(line["item_id"])
            for line, demand in zip(details, stored, strict=True)
            if not demand
        }
        recipes = await load_recipe_lines_by_item(self._db, legacy_ids)
        balances = await load_stock_balances(
            self._db, {r.stock_item_id for lines in recipes.values() for r in lines}
        )
        for index, (line, demand) in enumerate(zip(details, stored, strict=True)):
            recipe_lines: list[RecipeItem] = recipes.get(uuid.UUID(line["item_id"]), [])
            if demand or not recipe_lines:
                continue
            and_lines, or_groups = partition_recipe_for_availability(
                recipe_lines, resolve_effective_quantities(recipe_lines, None)
            )
            stored[index], _ = simulate_line_demand(
                and_lines, or_groups, int(line["qty"]), balances
            )
        return stored

    async def _lock_stock_for_edit(
        self, old_details: list[dict], new_items: list[OrderItemSchema]
    ) -> None:
        """Lock everything an edit touches up front, in one fixed order, to rule out deadlocks."""
        held = {sid for demand in await self._demand_of_details(old_details) for sid in demand}
        recipes = await load_recipe_lines_by_item(self._db, {i.item_id for i in new_items})
        wanted = {r.stock_item_id for lines in recipes.values() for r in lines}
        await load_stock_balances(self._db, held | wanted, lock=True)

    async def create_order(
        self, payload: OrderCreate, *, locale: str = "en", seller: User | None = None
    ) -> Order:
        default_flow = await ShopSettingsService(self._db).get_default_order_flow()
        flow = payload.order_flow or default_flow
        if flow == OrderFlow.TAKEAWAY and payload.table_id is not None:
            raise AppException(
                status_code=422,
                detail="Takeaway orders must not include a table.",
                code="takeaway_table_forbidden",
            )
        if flow == OrderFlow.DINE_IN and payload.table_id is None:
            raise AppException(
                status_code=422,
                detail="Dine-in orders require a table.",
                code="dine_in_table_required",
            )

        table: Table | None = None
        if flow == OrderFlow.DINE_IN:
            table_result = await self._db.execute(
                select(Table).where(Table.id == payload.table_id)
            )
            table = table_result.scalar_one_or_none()
            if table is None:
                raise AppException(status_code=422, detail="Table not found.", code="table_not_found")
            if not table.is_active:
                raise AppException(
                    status_code=422,
                    detail=f"Table '{table.name}' is not active.",
                    code="table_not_active",
                )

        tier = resolve_price_tier(payload.price_tier, seller)
        locked_details = await self._lock_details(payload.details, locale=locale, price_tier=tier)

        dtype, dval = validate_stored_discount(
            payload.discount_type.value if payload.discount_type else None,
            payload.discount_value,
        )

        pay_now = flow == OrderFlow.TAKEAWAY and payload.payment_method is not None
        if flow == OrderFlow.DINE_IN and payload.payment_method is not None:
            raise AppException(
                status_code=422,
                detail="payment_method is only allowed for takeaway orders at create.",
                code="dine_in_payment_forbidden",
            )

        if pay_now:
            for row in locked_details:
                row["served_qty"] = row["qty"]
                row["served_by"] = None

        order = Order(
            table_id=payload.table_id if flow == OrderFlow.DINE_IN else None,
            order_flow=flow.value,
            details=locked_details,
            note=payload.note,
            discount_type=dtype,
            discount_value=dval,
            status=OrderStatus.COMPLETED if pay_now else OrderStatus.PENDING,
        )
        self._db.add(order)
        # Reset needs_clearing when a new dine-in order opens for this table
        if table is not None and table.needs_clearing:
            table.needs_clearing = False
        await self._db.flush()
        await self._inventory_apply_for_details(locked_details, order.id, deduct=True)

        if pay_now:
            cashier = CashierService(self._db)
            shift = await cashier.require_open_shift()
            await cashier.record_payment(
                shift=shift,
                orders=[order],
                payment_method=payload.payment_method.value,
                cash_amount=payload.cash_amount,
            )
        return await self._saved(order)

    async def _saved(self, order: Order) -> Order:
        """Flush, then reload with everything the API response needs."""
        await self._db.flush()
        result = await self._db.execute(
            select(Order)
            .where(Order.id == order.id)
            .options(*_order_read())
            .execution_options(populate_existing=True)
        )
        return result.scalar_one()

    async def get_order(self, order_id: uuid.UUID, *, lock: bool = False) -> Order:
        query = select(Order).where(Order.id == order_id).options(*_order_read())
        if lock:
            query = query.with_for_update().execution_options(populate_existing=True)
        result = await self._db.execute(query)
        order = result.scalar_one_or_none()
        if order is None:
            raise AppException(status_code=404, detail="Order not found.", code="order_not_found")
        return order

    async def list_orders(
        self,
        status: OrderStatus | None = None,
        statuses: list[OrderStatus] | None = None,
        table_id: uuid.UUID | None = None,
        order_flow: OrderFlow | None = None,
        date_from: date | None = None,
        date_to: date | None = None,
        skip: int = 0,
        limit: int = 50,
    ) -> tuple[int, list[Order]]:
        query = select(Order)
        if statuses:
            query = query.where(Order.status.in_(statuses))
        elif status:
            query = query.where(Order.status == status)
        if table_id:
            query = query.where(Order.table_id == table_id)
        if order_flow:
            query = query.where(Order.order_flow == order_flow.value)
        query = query.where(*within_days(Order.created_at, date_from, date_to))

        count_result = await self._db.execute(query.with_only_columns(func.count(Order.id)))
        total = count_result.scalar_one()

        ordering = [Order.created_at.desc()]
        if order_flow == OrderFlow.TAKEAWAY:
            settled = case(
                (Order.status.in_([OrderStatus.COMPLETED, OrderStatus.CANCELLED]), 1),
                else_=0,
            )
            ordering.insert(0, settled)
        query = (
            query.order_by(*ordering)
            .offset(skip)
            .limit(limit)
            .options(*_order_read())
        )
        result = await self._db.execute(query)
        return total, list(result.scalars().all())

    async def pay_takeaway(self, order_id: uuid.UUID, payload: OrderPay) -> Order:
        """Record cashier payment for a takeaway order and mark it COMPLETED."""
        order = await self.get_order(order_id, lock=True)
        if order.order_flow != OrderFlow.TAKEAWAY:
            raise AppException(
                status_code=422,
                detail="Only takeaway orders can be paid via this endpoint.",
                code="not_takeaway_order",
            )
        if order.status in {OrderStatus.COMPLETED, OrderStatus.CANCELLED}:
            raise AppException(
                status_code=409,
                detail=f"Cannot pay a '{order.status}' order.",
                code="order_not_payable",
            )

        cashier = CashierService(self._db)
        shift = await cashier.require_open_shift()
        await cashier.record_payment(
            shift=shift,
            orders=[order],
            payment_method=payload.payment_method.value,
            cash_amount=payload.cash_amount,
        )
        order.status = OrderStatus.COMPLETED
        # Mark all lines served when paying (handover at counter).
        details = [dict(d) for d in order.details]
        for row in details:
            row["served_qty"] = row["qty"]
        order.details = details
        flag_modified(order, "details")
        return await self._saved(order)

    async def update_status(self, order_id: uuid.UUID, payload: OrderUpdateStatus) -> Order:
        order = await self.get_order(order_id, lock=True)
        allowed = ORDER_TRANSITIONS.get(order.status, set())
        if payload.status not in allowed:
            raise AppException(
                status_code=409,
                detail=f"Cannot transition from '{order.status}' to '{payload.status}'.",
                code="invalid_status_transition",
            )
        # Completing means "paid", so only the payment endpoints may do it.
        if payload.status == OrderStatus.COMPLETED:
            if order.order_flow == OrderFlow.TAKEAWAY:
                raise AppException(
                    status_code=409,
                    detail="Pay the takeaway order to complete it.",
                    code="takeaway_pay_required",
                )
            raise AppException(
                status_code=409,
                detail="Take payment for the table to complete this order.",
                code="table_pay_required",
            )
        if payload.status == OrderStatus.CANCELLED:
            was_paid = order.status == OrderStatus.COMPLETED
            if was_paid:
                await CashierService(self._db).refund_order(order)
            # A paid meal was usually eaten, so its ingredients only come back on request.
            if payload.restore_stock or not was_paid:
                await self._inventory_apply_for_details(list(order.details), order.id, deduct=False)

        order.status = payload.status
        return await self._saved(order)

    async def serve_item(
        self, order_id: uuid.UUID, payload: OrderServeItem, served_by: str | None
    ) -> Order:
        """Mark qty units of an item as served. Auto-completes to DELIVERED when all items served."""
        order = await self.get_order(order_id, lock=True)
        if order.status != OrderStatus.IN_PROGRESS:
            raise AppException(
                status_code=409,
                detail=f"Can only serve items on in-progress orders. Current status: '{order.status}'.",
                code="order_not_in_progress",
            )

        details = [dict(d) for d in order.details]
        matching = [d for d in details if d["item_id"] == str(payload.item_id)]
        if not matching:
            raise AppException(status_code=404, detail="Item not found in this order.", code="item_not_in_order")

        # The same dish can sit on several lines (different ingredient changes): fill them in turn.
        remaining = payload.qty
        for line in matching:
            served = line.get("served_qty", 0)
            step = min(remaining, line["qty"] - served)
            if step > 0:
                line["served_qty"] = served + step
                line["served_by"] = served_by
                remaining -= step

        order.details = details
        flag_modified(order, "details")
        if all(d.get("served_qty", 0) >= d["qty"] for d in details):
            order.status = OrderStatus.DELIVERED
        return await self._saved(order)

    async def update_items(
        self,
        order_id: uuid.UUID,
        payload: OrderUpdateItems,
        *,
        locale: str = "en",
        seller: User | None = None,
    ) -> Order:
        order = await self.get_order(order_id, lock=True)
        ensure_paid_order_editable(order, seller)
        if payload.details is not None:
            if order.status not in {OrderStatus.PENDING, OrderStatus.IN_PROGRESS}:
                raise AppException(
                    status_code=409,
                    detail=f"Cannot edit items on a '{order.status}' order.",
                    code="order_not_editable",
                )
            tier = resolve_price_tier(payload.price_tier, seller)
            old_details = [dict(d) for d in order.details]
            await self._lock_stock_for_edit(old_details, payload.details)
            await self._inventory_apply_for_details(old_details, order.id, deduct=False)
            locked_details = await self._lock_details(payload.details, locale=locale, price_tier=tier)
            await self._inventory_apply_for_details(locked_details, order.id, deduct=True)
            _carry_over_served(old_details, locked_details)
            order.details = locked_details
            flag_modified(order, "details")
        if "note" in payload.model_fields_set:
            if order.status == OrderStatus.CANCELLED:
                raise AppException(
                    status_code=409,
                    detail="Cannot edit the note of a cancelled order.",
                    code="order_not_editable",
                )
            order.note = (payload.note or "").strip() or None
        return await self._saved(order)

    async def update_discount(
        self, order_id: uuid.UUID, payload: OrderUpdateDiscount, *, actor: User | None = None
    ) -> Order:
        order = await self.get_order(order_id, lock=True)
        ensure_paid_order_editable(order, actor)
        if order.status == OrderStatus.CANCELLED:
            raise AppException(
                status_code=409,
                detail="Cannot change discount on a cancelled order.",
                code="order_discount_not_editable",
            )
        dtype, dval = validate_stored_discount(
            payload.discount_type.value if payload.discount_type else None,
            payload.discount_value,
        )
        order.discount_type = dtype
        order.discount_value = dval
        if order.status == OrderStatus.COMPLETED:
            await self._db.flush()
            await CashierService(self._db).reprice_after_discount_change(order)
        return await self._saved(order)

    async def delete_order(self, order_id: uuid.UUID) -> None:
        order = await self.get_order(order_id, lock=True)
        if order.status != OrderStatus.CANCELLED:
            raise AppException(
                status_code=409,
                detail=f"Can only delete cancelled orders. Current status: {order.status}",
                code="order_not_cancelled",
            )
        if order.payment_id is not None:
            raise AppException(
                status_code=409,
                detail="A refunded order must be kept so past revenue stays correct.",
                code="order_has_payment",
            )
        await self._db.delete(order)
        await self._db.flush()

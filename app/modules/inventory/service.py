from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import AppException
from app.core.shop_time import within_days
from app.modules.inventory.models import StockEntry, StockItem
from app.modules.inventory.reporting import SYSTEM_STOCK_ACTOR
from app.modules.inventory.schemas import StockEntryCreate, StockItemCreate, StockItemUpdate
from app.modules.menu.models import MenuItem
from app.modules.recipes.models import RecipeItem


def _entry_filters(date_from: date | None, date_to: date | None, direction: str) -> list:
    filters = within_days(StockEntry.created_at, date_from, date_to)
    if direction == "in":
        filters.append(StockEntry.quantity > 0)
    elif direction == "out":
        filters.append(StockEntry.quantity < 0)
    return filters


def _new_entry(
    item: StockItem,
    quantity: float,
    *,
    unit_price: float | None = None,
    note: str | None = None,
    created_by: str | None = None,
    supplier_id: uuid.UUID | None = None,
) -> StockEntry:
    """Apply a movement to a locked stock item and return its log entry."""
    new_qty = float(item.current_quantity) + quantity
    if new_qty < 0:
        raise AppException(
            status_code=409,
            detail="Adjustment would result in negative stock quantity.",
            code="stock_quantity_negative",
        )
    if unit_price is None and item.default_unit_price is not None:
        unit_price = float(item.default_unit_price)
    item.current_quantity = new_qty
    return StockEntry(
        stock_item_id=item.id,
        quantity=quantity,
        unit_price=unit_price,
        total_cost=round(quantity * unit_price, 2) if unit_price is not None else None,
        note=note,
        created_by=created_by,
        supplier_id=supplier_id if supplier_id is not None else item.supplier_id,
    )


class InventoryService:
    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    # ── StockItem CRUD ────────────────────────────────────────────────────────

    async def list_items(self) -> list[StockItem]:
        result = await self._db.execute(
            select(StockItem).options(selectinload(StockItem.supplier)).order_by(StockItem.name)
        )
        return list(result.scalars().all())

    async def list_low_stock_items(self) -> list[StockItem]:
        """Return items where current_quantity <= low_stock_threshold (threshold set)."""
        result = await self._db.execute(
            select(StockItem)
            .options(selectinload(StockItem.supplier))
            .where(
                StockItem.low_stock_threshold.is_not(None),
                StockItem.current_quantity <= StockItem.low_stock_threshold,
            )
            .order_by(StockItem.name)
        )
        return list(result.scalars().all())

    async def get_item(self, item_id: uuid.UUID, *, lock: bool = False) -> StockItem:
        query = select(StockItem).options(selectinload(StockItem.supplier)).where(StockItem.id == item_id)
        if lock:
            query = query.with_for_update().execution_options(populate_existing=True)
        result = await self._db.execute(query)
        item = result.scalar_one_or_none()
        if item is None:
            raise AppException(status_code=404, detail="Stock item not found.", code="stock_item_not_found")
        return item

    async def create_item(self, payload: StockItemCreate) -> StockItem:
        existing = await self._db.execute(select(StockItem).where(StockItem.name == payload.name))
        if existing.scalar_one_or_none():
            raise AppException(status_code=409, detail="Stock item name already exists.", code="stock_item_name_exists")
        item = StockItem(**payload.model_dump())
        self._db.add(item)
        await self._db.flush()
        # Re-fetch with supplier loaded
        return await self.get_item(item.id)

    async def update_item(self, item_id: uuid.UUID, payload: StockItemUpdate) -> StockItem:
        item = await self.get_item(item_id)
        if payload.name is not None and payload.name != item.name:
            existing = await self._db.execute(select(StockItem).where(StockItem.name == payload.name))
            if existing.scalar_one_or_none():
                raise AppException(status_code=409, detail="Stock item name already exists.", code="stock_item_name_exists")
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(item, field, value)
        await self._db.flush()
        return await self.get_item(item.id)

    async def delete_item(self, item_id: uuid.UUID) -> None:
        item = await self.get_item(item_id)
        used_by = await self._db.execute(
            select(MenuItem.name)
            .join(RecipeItem, RecipeItem.menu_item_id == MenuItem.id)
            .where(RecipeItem.stock_item_id == item_id)
            .order_by(MenuItem.name)
        )
        dishes = list(used_by.scalars().all())
        if dishes:
            raise AppException(
                status_code=409,
                detail=f"Used in the recipe of: {', '.join(dishes)}.",
                code="stock_item_in_recipe",
            )
        await self._db.delete(item)
        await self._db.flush()

    # ── Stock entries ─────────────────────────────────────────────────────────

    async def list_entries(
        self,
        item_id: uuid.UUID,
        date_from: date | None = None,
        date_to: date | None = None,
        direction: str = "all",
    ) -> list[StockEntry]:
        await self.get_item(item_id)  # ensure item exists
        query = (
            select(StockEntry)
            .options(selectinload(StockEntry.supplier))
            .where(StockEntry.stock_item_id == item_id, *_entry_filters(date_from, date_to, direction))
        )
        result = await self._db.execute(query.order_by(StockEntry.created_at.desc()))
        return list(result.scalars().all())

    async def list_all_entries(
        self,
        date_from: date | None = None,
        date_to: date | None = None,
        direction: str = "all",
    ) -> list[StockEntry]:
        query = (
            select(StockEntry)
            .options(selectinload(StockEntry.stock_item), selectinload(StockEntry.supplier))
            .where(*_entry_filters(date_from, date_to, direction))
        )
        result = await self._db.execute(query.order_by(StockEntry.created_at.desc()))
        return list(result.scalars().all())

    async def add_entry(
        self, item_id: uuid.UUID, payload: StockEntryCreate, created_by: str | None = None
    ) -> StockEntry:
        item = await self.get_item(item_id, lock=True)
        entry = _new_entry(
            item,
            payload.quantity,
            unit_price=payload.unit_price,
            note=payload.note,
            created_by=created_by,
            supplier_id=payload.supplier_id,
        )
        self._db.add(entry)
        await self._db.flush()
        # Re-fetch with supplier loaded
        result = await self._db.execute(
            select(StockEntry).options(selectinload(StockEntry.supplier)).where(StockEntry.id == entry.id)
        )
        return result.scalar_one()

    async def apply_moves(
        self, moves: list[tuple[uuid.UUID, float]], *, note: str, created_by: str
    ) -> None:
        """Apply many signed quantity changes in one go. Stock items deleted since are skipped."""
        ids = {stock_item_id for stock_item_id, _ in moves}
        if not ids:
            return
        result = await self._db.execute(
            select(StockItem)
            .where(StockItem.id.in_(ids))
            .order_by(StockItem.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        items = {item.id: item for item in result.scalars().all()}
        for stock_item_id, quantity in moves:
            item = items.get(stock_item_id)
            if item is not None:
                self._db.add(_new_entry(item, quantity, note=note, created_by=created_by))
        await self._db.flush()

    async def get_entry(self, entry_id: uuid.UUID) -> StockEntry:
        result = await self._db.execute(
            select(StockEntry)
            .options(selectinload(StockEntry.stock_item))
            .where(StockEntry.id == entry_id)
        )
        entry = result.scalar_one_or_none()
        if entry is None:
            raise AppException(status_code=404, detail="Stock entry not found.", code="stock_entry_not_found")
        return entry

    async def delete_entry(self, entry_id: uuid.UUID) -> None:
        entry = await self.get_entry(entry_id)
        if entry.created_by == SYSTEM_STOCK_ACTOR:
            # The order still counts on this movement and returns it when cancelled.
            raise AppException(
                status_code=409,
                detail="This movement belongs to an order. Edit or cancel the order instead.",
                code="stock_entry_from_order",
            )
        item = await self.get_item(entry.stock_item_id, lock=True)
        new_qty = float(item.current_quantity) - float(entry.quantity)
        if new_qty < 0:
            raise AppException(
                status_code=409,
                detail="Deletion would result in negative stock quantity.",
                code="stock_quantity_negative",
            )

        item.current_quantity = new_qty
        await self._db.delete(entry)
        await self._db.flush()

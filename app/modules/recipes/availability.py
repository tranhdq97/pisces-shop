"""Stock availability vs recipe lines for menu items and order validation."""

from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppException
from app.modules.orders.ingredients import resolve_effective_quantities
from app.modules.recipes.models import RecipeItem
from app.modules.recipes.substitutes import (
    load_recipe_lines_by_item,
    load_stock_balances,
    max_portions_for_recipe,
    partition_recipe_for_availability,
    simulate_line_demand,
)


async def max_orderable_qty_by_menu_item(
    db: AsyncSession, menu_item_ids: list[uuid.UUID]
) -> dict[uuid.UUID, int | None]:
    """
    Max portions from current stock.
    AND lines: min floor(stock / qty). OR groups: sum of floors across alternatives.
    None means no recipe / no stock constraint.
    """
    recipes = await load_recipe_lines_by_item(db, menu_item_ids)
    stock_qty = {
        line.stock_item_id: float(line.stock_item.current_quantity)
        for lines in recipes.values()
        for line in lines
    }

    out: dict[uuid.UUID, int | None] = {}
    for mid, recipe_lines in recipes.items():
        if not recipe_lines:
            out[mid] = None
            continue
        effective = resolve_effective_quantities(recipe_lines, None)
        and_lines, or_groups = partition_recipe_for_availability(recipe_lines, effective)
        out[mid] = max_portions_for_recipe(and_lines, or_groups, stock_qty)
    return out


def raise_insufficient_ingredients(
    shortage_rows: list[tuple[str, str, float, float]], *, locale: str
) -> None:
    if locale == "vi":
        parts = [
            f'"{nm}": cần {need_amt:g} {u}, hiện có {have_amt:g} {u}'
            for nm, u, need_amt, have_amt in shortage_rows
        ]
        detail = "Không đủ nguyên liệu cho đơn hàng này: " + "; ".join(parts)
    else:
        parts = [
            f"'{nm}': need {need_amt:g} {u}, have {have_amt:g} {u}"
            for nm, u, need_amt, have_amt in shortage_rows
        ]
        detail = "Insufficient ingredients for this order: " + "; ".join(parts)
    raise AppException(
        status_code=422,
        detail=detail,
        code="insufficient_ingredients_for_order",
    )


async def plan_order_lines_demand(
    db: AsyncSession,
    lines: list[tuple[uuid.UUID, int, list | None]],
    recipes: dict[uuid.UUID, list[RecipeItem]],
) -> tuple[list[dict[uuid.UUID, float]], list[tuple[str, str, float, float]]]:
    """
    Simulate an order's ingredient demand with OR-group priority allocation.
    Returns per-line demand dicts and any shortage rows. Locks the stock rows until commit.
    """
    stock_ids = {line.stock_item_id for recipe in recipes.values() for line in recipe}
    stock_balances = await load_stock_balances(db, stock_ids, lock=True)

    per_line: list[dict[uuid.UUID, float]] = []
    all_shortages: list[tuple[str, str, float, float]] = []

    for menu_item_id, qty, adjustments in lines:
        recipe_lines = recipes[menu_item_id]
        effective = resolve_effective_quantities(recipe_lines, adjustments)
        and_lines, or_groups = partition_recipe_for_availability(recipe_lines, effective)
        demand, shortages = simulate_line_demand(and_lines, or_groups, qty, stock_balances)
        per_line.append(demand)
        all_shortages.extend(shortages)

    return per_line, all_shortages

"""
Backfill `unit_cost` on existing order line items in `orders.details` (JSONB).

Uses the same recipe-cost rules as new orders (`recipe_unit_costs`).

Usage (from project root, .env with DATABASE_URL):

    PYTHONPATH=. venv/bin/python scripts/backfill_order_unit_costs.py --dry-run
    PYTHONPATH=. venv/bin/python scripts/backfill_order_unit_costs.py
    PYTHONPATH=. venv/bin/python scripts/backfill_order_unit_costs.py --overwrite
"""

from __future__ import annotations

import argparse
import asyncio
import sys
import uuid
from pathlib import Path

_root = Path(__file__).resolve().parent.parent
if str(_root) not in sys.path:
    sys.path.insert(0, str(_root))

from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm.attributes import flag_modified

from app.core.config import settings
from app.modules.orders.models import Order
from app.modules.recipes.service import recipe_unit_costs


async def _run(*, dry_run: bool, overwrite: bool) -> None:
    engine = create_async_engine(settings.DATABASE_URL, echo=False)
    Session = async_sessionmaker(engine, expire_on_commit=False)

    updated_orders = 0
    updated_lines = 0
    skipped_lines = 0

    async with Session() as session:
        orders = (await session.execute(select(Order).order_by(Order.created_at))).scalars().all()
        for order in orders:
            details = list(order.details or [])
            if not details:
                continue

            item_ids: list[uuid.UUID] = []
            for line in details:
                raw = line.get("item_id")
                if not raw:
                    continue
                item_ids.append(uuid.UUID(str(raw)))

            costs = await recipe_unit_costs(session, item_ids)
            changed = False

            for line in details:
                raw = line.get("item_id")
                if not raw:
                    continue
                item_id = uuid.UUID(str(raw))
                has_cost = line.get("unit_cost") is not None
                if has_cost and not overwrite:
                    skipped_lines += 1
                    continue
                cost = costs.get(item_id)
                if cost is None and not overwrite and not has_cost:
                    skipped_lines += 1
                    continue
                prev = line.get("unit_cost")
                if prev == cost and has_cost:
                    continue
                line["unit_cost"] = cost
                changed = True
                updated_lines += 1

            if changed:
                order.details = details
                flag_modified(order, "details")
                updated_orders += 1

        if dry_run:
            await session.rollback()
            print(
                f"[dry-run] would update {updated_orders} orders, {updated_lines} lines "
                f"({skipped_lines} lines left unchanged)"
            )
        else:
            await session.commit()
            print(
                f"Updated {updated_orders} orders, {updated_lines} lines "
                f"({skipped_lines} lines left unchanged)"
            )

    await engine.dispose()


def main() -> None:
    p = argparse.ArgumentParser(description="Backfill unit_cost on order.details lines")
    p.add_argument("--dry-run", action="store_true", help="Show counts without writing")
    p.add_argument(
        "--overwrite",
        action="store_true",
        help="Replace existing unit_cost values (default: only fill missing)",
    )
    args = p.parse_args()
    asyncio.run(_run(dry_run=args.dry_run, overwrite=args.overwrite))


if __name__ == "__main__":
    main()

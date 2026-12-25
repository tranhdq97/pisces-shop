"""Menu item thumbnails, wholesale price tiers, and locked unit_cost on order lines."""
import uuid
from decimal import Decimal

from app.core.enums import PriceTier
from app.core.shop_time import shop_today
from app.modules.dashboard.service import DashboardService
from app.modules.inventory.models import StockItem
from app.modules.inventory.schemas import StockEntryCreate
from app.modules.inventory.service import InventoryService
from app.modules.menu.schemas import CategoryCreate, MenuItemCreate
from app.modules.menu.service import MenuService
from app.modules.recipes.models import RecipeItem

WEBP_BYTES = b"RIFF\x24\x00\x00\x00WEBPVP8 " + b"\x00" * 32
PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


async def _make_item(db, price="30.00", wholesale=None):
    cat = await MenuService(db).create_category(CategoryCreate(name=f"Img-{uuid.uuid4().hex[:6]}"))
    return await MenuService(db).create_item(
        MenuItemCreate(
            name=f"Dish-{uuid.uuid4().hex[:4]}",
            price=Decimal(price),
            wholesale_price=Decimal(wholesale) if wholesale else None,
            category_id=cat.id,
        )
    )


async def _add_recipe(db, menu_item, unit_price=5.0, qty="2.0"):
    stock = StockItem(name=f"S-{uuid.uuid4().hex[:4]}", unit="kg")
    db.add(stock)
    await db.flush()
    await InventoryService(db).add_entry(
        stock.id, StockEntryCreate(quantity=100.0, unit_price=unit_price, note="t"), created_by="t"
    )
    db.add(RecipeItem(menu_item_id=menu_item.id, stock_item_id=stock.id, quantity=Decimal(qty)))
    await db.flush()


def _upload(client, item_id, token, data, name="t.webp", mime="image/webp"):
    return client.put(
        f"/api/v1/menu/items/{item_id}/image",
        files={"file": (name, data, mime)},
        headers=_auth(token),
    )


async def _takeaway(client, token, item, qty=1, **extra):
    return await client.post(
        "/api/v1/orders",
        json={"order_flow": "takeaway", "details": [{"item_id": str(item.id), "qty": qty}], **extra},
        headers=_auth(token),
    )


# ---------------------------------------------------------------------------
# Thumbnails
# ---------------------------------------------------------------------------

async def test_upload_get_and_delete_image(client, manager_token, db_session):
    item = await _make_item(db_session)
    r = await _upload(client, item.id, manager_token, WEBP_BYTES)
    assert r.status_code == 200, r.text
    url = r.json()["image_url"]
    assert url.startswith(f"/api/v1/menu/items/{item.id}/image?v=")

    img = await client.get(url)
    assert img.status_code == 200
    assert img.headers["content-type"] == "image/webp"
    assert "immutable" in img.headers["cache-control"]
    assert img.content == WEBP_BYTES

    listed = await client.get("/api/v1/menu/items", headers=_auth(manager_token))
    row = next(i for i in listed.json() if i["id"] == str(item.id))
    assert row["image_url"] == url

    d = await client.delete(f"/api/v1/menu/items/{item.id}/image", headers=_auth(manager_token))
    assert d.status_code == 200
    assert d.json()["image_url"] is None
    assert (await client.get(url)).status_code == 404


async def test_image_mime_sniffed_not_trusted(client, manager_token, db_session):
    item = await _make_item(db_session)
    r = await _upload(client, item.id, manager_token, PNG_BYTES, name="x.webp", mime="image/webp")
    assert r.status_code == 200
    img = await client.get(r.json()["image_url"])
    assert img.headers["content-type"] == "image/png"


async def test_image_rejects_non_image(client, manager_token, db_session):
    item = await _make_item(db_session)
    r = await _upload(client, item.id, manager_token, b"<svg></svg>", name="x.svg", mime="image/svg+xml")
    assert r.status_code == 415


async def test_image_rejects_too_large(client, manager_token, db_session):
    item = await _make_item(db_session)
    r = await _upload(client, item.id, manager_token, WEBP_BYTES + b"\x00" * (21 * 1024))
    assert r.status_code == 413


async def test_image_upload_requires_menu_edit(client, waiter_token, db_session):
    item = await _make_item(db_session)
    r = await _upload(client, item.id, waiter_token, WEBP_BYTES)
    assert r.status_code == 403


# ---------------------------------------------------------------------------
# Wholesale price on menu items
# ---------------------------------------------------------------------------

async def test_wholesale_price_set_and_clear(client, manager_token, db_session):
    item = await _make_item(db_session, wholesale="25.00")
    r = await client.patch(
        f"/api/v1/menu/items/{item.id}", json={"name": "Renamed"}, headers=_auth(manager_token)
    )
    assert Decimal(r.json()["wholesale_price"]) == Decimal("25.00")
    r = await client.patch(
        f"/api/v1/menu/items/{item.id}", json={"wholesale_price": None}, headers=_auth(manager_token)
    )
    assert r.status_code == 200
    assert r.json()["wholesale_price"] is None


# ---------------------------------------------------------------------------
# User price tier
# ---------------------------------------------------------------------------

async def test_price_tier_default_retail_and_superadmin_can_set(
    client, superadmin_token, waiter_user, waiter_token
):
    me = await client.get("/api/v1/auth/me", headers=_auth(waiter_token))
    assert me.json()["price_tier"] == "retail"

    r = await client.patch(
        f"/api/v1/auth/users/{waiter_user.id}/price-tier",
        json={"price_tier": "wholesale"},
        headers=_auth(superadmin_token),
    )
    assert r.status_code == 200
    assert r.json()["price_tier"] == "wholesale"


async def test_price_tier_admin_forbidden(client, admin_token, waiter_user):
    r = await client.patch(
        f"/api/v1/auth/users/{waiter_user.id}/price-tier",
        json={"price_tier": "wholesale"},
        headers=_auth(admin_token),
    )
    assert r.status_code == 403


# ---------------------------------------------------------------------------
# Order pricing by tier
# ---------------------------------------------------------------------------

async def test_retail_user_gets_retail_price(client, waiter_token, db_session):
    item = await _make_item(db_session, wholesale="20.00")
    r = await _takeaway(client, waiter_token, item)
    line = r.json()["details"][0]
    assert float(line["unit_price"]) == 30.0
    assert line["price_tier"] == "retail"


async def test_retail_user_cannot_request_wholesale(client, waiter_token, db_session):
    item = await _make_item(db_session, wholesale="20.00")
    r = await _takeaway(client, waiter_token, item, price_tier="wholesale")
    assert r.status_code == 403
    assert r.json()["code"] == "wholesale_not_allowed"


async def test_client_cannot_send_unit_price(client, waiter_token, db_session):
    item = await _make_item(db_session, wholesale="20.00")
    r = await client.post(
        "/api/v1/orders",
        json={
            "order_flow": "takeaway",
            "details": [{"item_id": str(item.id), "qty": 1, "unit_price": 1}],
        },
        headers=_auth(waiter_token),
    )
    assert float(r.json()["details"][0]["unit_price"]) == 30.0


async def test_wholesale_user_defaults_to_wholesale_and_can_pick_retail(
    client, waiter_user, waiter_token, db_session
):
    waiter_user.price_tier = PriceTier.WHOLESALE
    await db_session.flush()
    item = await _make_item(db_session, wholesale="20.00")

    r = await _takeaway(client, waiter_token, item, qty=2)
    line = r.json()["details"][0]
    assert float(line["unit_price"]) == 20.0
    assert float(line["subtotal"]) == 40.0
    assert line["price_tier"] == "wholesale"

    r = await _takeaway(client, waiter_token, item, price_tier="retail")
    assert float(r.json()["details"][0]["unit_price"]) == 30.0


async def test_wholesale_falls_back_to_retail_when_item_has_none(
    client, waiter_user, waiter_token, db_session
):
    waiter_user.price_tier = PriceTier.WHOLESALE
    await db_session.flush()
    item = await _make_item(db_session)
    r = await _takeaway(client, waiter_token, item)
    line = r.json()["details"][0]
    assert float(line["unit_price"]) == 30.0
    assert line["price_tier"] == "retail"


async def test_superadmin_may_sell_wholesale(client, superadmin_token, db_session):
    item = await _make_item(db_session, wholesale="20.00")
    r = await _takeaway(client, superadmin_token, item, price_tier="wholesale")
    assert float(r.json()["details"][0]["unit_price"]) == 20.0


async def test_edit_reprices_by_editor_tier(
    client, waiter_user, waiter_token, manager_token, db_session
):
    waiter_user.price_tier = PriceTier.WHOLESALE
    await db_session.flush()
    item = await _make_item(db_session, wholesale="20.00")
    order = (await _takeaway(client, waiter_token, item)).json()
    assert float(order["details"][0]["unit_price"]) == 20.0

    r = await client.patch(
        f"/api/v1/orders/{order['id']}/items",
        json={"details": [{"item_id": str(item.id), "qty": 1}]},
        headers=_auth(manager_token),
    )
    assert r.status_code == 200
    assert float(r.json()["details"][0]["unit_price"]) == 30.0

    r = await client.patch(
        f"/api/v1/orders/{order['id']}/items",
        json={"details": [{"item_id": str(item.id), "qty": 1}], "price_tier": "wholesale"},
        headers=_auth(manager_token),
    )
    assert r.status_code == 403


# ---------------------------------------------------------------------------
# unit_cost locked on order lines + dashboard cost
# ---------------------------------------------------------------------------

async def test_unit_cost_locked_on_line(client, waiter_token, db_session):
    item = await _make_item(db_session)
    await _add_recipe(db_session, item, unit_price=5.0, qty="2.0")
    r = await _takeaway(client, waiter_token, item, qty=3)
    assert float(r.json()["details"][0]["unit_cost"]) == 10.0


async def test_unit_cost_null_without_recipe(client, waiter_token, db_session):
    item = await _make_item(db_session)
    r = await _takeaway(client, waiter_token, item)
    assert r.json()["details"][0]["unit_cost"] is None


async def test_dashboard_top_item_cost(client, manager_token, db_session):
    costed = await _make_item(db_session)
    await _add_recipe(db_session, costed, unit_price=5.0, qty="2.0")
    uncosted = await _make_item(db_session)
    await client.post(
        "/api/v1/cashier/shift/open",
        json={"opening_cash": 0, "opening_transfer": 0},
        headers=_auth(manager_token),
    )
    for item in (costed, uncosted):
        r = await _takeaway(client, manager_token, item, qty=3, payment_method="cash")
        assert r.status_code == 201, r.text

    today = shop_today()
    summary = await DashboardService(db_session).get_summary(today, today)
    by_id = {t.item_id: t for t in summary.top_items}
    assert by_id[str(costed.id)].total_cost == Decimal("30.00")
    assert by_id[str(costed.id)].cost_complete is True
    assert by_id[str(uncosted.id)].total_cost is None
    assert by_id[str(uncosted.id)].cost_complete is False

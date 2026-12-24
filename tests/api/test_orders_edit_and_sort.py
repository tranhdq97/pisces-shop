"""PATCH /orders/{id}/items with note, and takeaway list ordering (unpaid first)."""
import uuid
from decimal import Decimal

from app.modules.menu.schemas import CategoryCreate, MenuItemCreate
from app.modules.menu.service import MenuService


async def _make_item(db_session, price="12.00"):
    cat = await MenuService(db_session).create_category(
        CategoryCreate(name=f"EditCat-{uuid.uuid4().hex[:6]}")
    )
    return await MenuService(db_session).create_item(
        MenuItemCreate(name="Edit Dish", price=Decimal(price), category_id=cat.id)
    )


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


async def _create(client, token, item, **extra):
    body = {"details": [{"item_id": str(item.id), "qty": 1}], **extra}
    r = await client.post("/api/v1/orders", json=body, headers=_auth(token))
    assert r.status_code == 201, r.text
    return r.json()


async def _open_shift(client, token):
    r = await client.post(
        "/api/v1/cashier/shift/open",
        json={"opening_cash": 0, "opening_transfer": 0},
        headers=_auth(token),
    )
    assert r.status_code == 200


# ---------------------------------------------------------------------------
# Edit order: items + note
# ---------------------------------------------------------------------------

async def test_edit_items_and_note_together(client, manager_token, db_session, test_table):
    item = await _make_item(db_session)
    order = await _create(client, manager_token, item, table_id=str(test_table.id), note="old")
    r = await client.patch(
        f"/api/v1/orders/{order['id']}/items",
        json={"details": [{"item_id": str(item.id), "qty": 3}], "note": "  ít cay  "},
        headers=_auth(manager_token),
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["details"][0]["qty"] == 3
    assert data["note"] == "ít cay"


async def test_edit_items_without_note_keeps_note(client, manager_token, db_session, test_table):
    item = await _make_item(db_session)
    order = await _create(client, manager_token, item, table_id=str(test_table.id), note="keep me")
    r = await client.patch(
        f"/api/v1/orders/{order['id']}/items",
        json={"details": [{"item_id": str(item.id), "qty": 2}]},
        headers=_auth(manager_token),
    )
    assert r.status_code == 200
    assert r.json()["note"] == "keep me"


async def test_note_only_on_completed_order(client, superadmin_token, db_session):
    item = await _make_item(db_session)
    await _open_shift(client, superadmin_token)
    order = await _create(client, superadmin_token, item, order_flow="takeaway", payment_method="transfer")
    assert order["status"] == "completed"
    r = await client.patch(
        f"/api/v1/orders/{order['id']}/items",
        json={"note": "khách lấy thêm túi"},
        headers=_auth(superadmin_token),
    )
    assert r.status_code == 200
    assert r.json()["note"] == "khách lấy thêm túi"
    assert r.json()["details"][0]["qty"] == 1


async def test_clear_note(client, manager_token, db_session, test_table):
    item = await _make_item(db_session)
    order = await _create(client, manager_token, item, table_id=str(test_table.id), note="x")
    r = await client.patch(
        f"/api/v1/orders/{order['id']}/items",
        json={"note": None},
        headers=_auth(manager_token),
    )
    assert r.status_code == 200
    assert r.json()["note"] is None


async def test_items_on_completed_order_rejected(client, superadmin_token, db_session):
    item = await _make_item(db_session)
    await _open_shift(client, superadmin_token)
    order = await _create(client, superadmin_token, item, order_flow="takeaway", payment_method="transfer")
    r = await client.patch(
        f"/api/v1/orders/{order['id']}/items",
        json={"details": [{"item_id": str(item.id), "qty": 2}], "note": "x"},
        headers=_auth(superadmin_token),
    )
    assert r.status_code == 409


async def test_non_superadmin_cannot_edit_paid_order(client, manager_token, db_session):
    item = await _make_item(db_session)
    await _open_shift(client, manager_token)
    order = await _create(client, manager_token, item, order_flow="takeaway", payment_method="transfer")
    assert order["status"] == "completed"

    r = await client.patch(
        f"/api/v1/orders/{order['id']}/items",
        json={"note": "sửa sau thanh toán"},
        headers=_auth(manager_token),
    )
    assert r.status_code == 403
    assert r.json()["code"] == "paid_order_superadmin_only"

    r = await client.patch(
        f"/api/v1/orders/{order['id']}/discount",
        json={"discount_type": "fixed", "discount_value": 1},
        headers=_auth(manager_token),
    )
    assert r.status_code == 403
    assert r.json()["code"] == "paid_order_superadmin_only"


async def test_create_with_payment_requires_pay_permission(client, kitchen_token, db_session):
    item = await _make_item(db_session)
    r = await client.post(
        "/api/v1/orders",
        json={
            "order_flow": "takeaway",
            "payment_method": "cash",
            "details": [{"item_id": str(item.id), "qty": 1}],
        },
        headers=_auth(kitchen_token),
    )
    assert r.status_code == 403
    assert r.json()["code"] == "insufficient_permissions"


async def test_pay_endpoints_require_pay_permission(
    client, kitchen_token, manager_token, db_session, test_table
):
    item = await _make_item(db_session)
    takeaway = await _create(client, manager_token, item, order_flow="takeaway")
    await _create(client, manager_token, item, table_id=str(test_table.id))

    r = await client.post(
        f"/api/v1/orders/{takeaway['id']}/pay",
        json={"payment_method": "cash"},
        headers=_auth(kitchen_token),
    )
    assert r.status_code == 403

    r = await client.patch(
        f"/api/v1/tables/{test_table.id}/pay",
        json={"payment_method": "cash"},
        headers=_auth(kitchen_token),
    )
    assert r.status_code == 403


async def test_superadmin_can_change_discount_on_paid_order(client, superadmin_token, db_session):
    item = await _make_item(db_session)
    await _open_shift(client, superadmin_token)
    order = await _create(client, superadmin_token, item, order_flow="takeaway", payment_method="transfer")
    r = await client.patch(
        f"/api/v1/orders/{order['id']}/discount",
        json={"discount_type": "fixed", "discount_value": 2},
        headers=_auth(superadmin_token),
    )
    assert r.status_code == 200, r.text


async def test_note_on_cancelled_order_rejected(client, manager_token, db_session, test_table):
    item = await _make_item(db_session)
    order = await _create(client, manager_token, item, table_id=str(test_table.id))
    await client.patch(
        f"/api/v1/orders/{order['id']}/status",
        json={"status": "cancelled"},
        headers=_auth(manager_token),
    )
    r = await client.patch(
        f"/api/v1/orders/{order['id']}/items",
        json={"note": "late"},
        headers=_auth(manager_token),
    )
    assert r.status_code == 409


async def test_empty_edit_payload_rejected(client, manager_token, db_session, test_table):
    item = await _make_item(db_session)
    order = await _create(client, manager_token, item, table_id=str(test_table.id))
    r = await client.patch(
        f"/api/v1/orders/{order['id']}/items", json={}, headers=_auth(manager_token)
    )
    assert r.status_code == 422


# ---------------------------------------------------------------------------
# Takeaway ordering
# ---------------------------------------------------------------------------

async def test_takeaway_list_puts_unpaid_first(client, manager_token, db_session):
    item = await _make_item(db_session)
    await _open_shift(client, manager_token)
    unpaid_old = await _create(client, manager_token, item, order_flow="takeaway")
    paid = await _create(client, manager_token, item, order_flow="takeaway", payment_method="cash")
    unpaid_new = await _create(client, manager_token, item, order_flow="takeaway")

    r = await client.get(
        "/api/v1/orders", params={"order_flow": "takeaway"}, headers=_auth(manager_token)
    )
    assert r.status_code == 200
    ids = [o["id"] for o in r.json()["items"]]
    assert ids.index(unpaid_old["id"]) < ids.index(paid["id"])
    assert ids.index(unpaid_new["id"]) < ids.index(paid["id"])

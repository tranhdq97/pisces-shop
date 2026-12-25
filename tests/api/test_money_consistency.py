"""One bill, one number: payments, dashboard, P&L and the shift drawer must agree."""
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import select

from app.core.shop_time import shop_today, shop_tz
from app.modules.cashier.models import Payment, PaymentKind
from app.modules.menu.schemas import CategoryCreate, MenuItemCreate
from app.modules.menu.service import MenuService
from app.modules.orders.models import Order


@pytest.fixture
def api(client, superadmin_token):
    async def call(method, path, **kwargs):
        return await client.request(
            method, f"/api/v1{path}", headers={"Authorization": f"Bearer {superadmin_token}"}, **kwargs
        )

    return call


@pytest.fixture
async def dish(db_session):
    menu = MenuService(db_session)
    category = await menu.create_category(CategoryCreate(name=f"C-{uuid.uuid4().hex[:6]}"))
    return await menu.create_item(
        MenuItemCreate(name="Dish", price=Decimal("100000"), category_id=category.id)
    )


async def _open_shift(api):
    r = await api("POST", "/cashier/shift/open", json={"opening_cash": 0, "opening_transfer": 0})
    assert r.status_code == 200


async def _order(api, dish, table=None, **extra):
    body = {"details": [{"item_id": str(dish.id), "qty": 1}], **extra}
    body |= {"table_id": str(table.id), "order_flow": "dine_in"} if table else {"order_flow": "takeaway"}
    r = await api("POST", "/orders", json=body)
    assert r.status_code == 201, r.text
    return r.json()


async def _revenue(api):
    """(dashboard total, dashboard daily sum, monthly P&L, yearly P&L) for the current period."""
    today = shop_today()
    dash = (await api("GET", f"/dashboard/summary?date_from={today}&date_to={today}")).json()
    month = (await api("GET", f"/financials/pnl?year={today.year}&month={today.month}")).json()
    year = (await api("GET", f"/financials/pnl/yearly?year={today.year}")).json()
    return (
        float(dash["total_revenue"]),
        sum(float(d["revenue"]) for d in dash["daily_revenue"]),
        month["revenue"],
        year["revenue"],
    )


async def _drawer(api):
    return (await api("GET", "/cashier/shift/current")).json()["summary"]


async def test_order_and_bill_discounts_give_one_revenue_figure(api, dish, test_table):
    await _open_shift(api)
    await _order(api, dish, test_table, discount_type="fixed", discount_value=10000)
    paid = await api(
        "PATCH",
        f"/tables/{test_table.id}/pay",
        json={"payment_method": "cash", "discount_type": "fixed", "discount_value": 20000},
    )
    assert paid.json()["total_amount"] == 70000
    assert await _revenue(api) == (70000, 70000, 70000, 70000)
    assert float((await _drawer(api))["expected_cash"]) == 70000


async def test_bill_is_split_across_orders_without_losing_a_dong(api, dish, test_table, db_session):
    await _open_shift(api)
    for _ in range(3):
        await _order(api, dish, test_table)
    paid = await api(
        "PATCH",
        f"/tables/{test_table.id}/pay",
        json={"payment_method": "cash", "discount_type": "fixed", "discount_value": 100000.01},
    )
    shares = (await db_session.execute(select(Order.paid_amount))).scalars().all()
    assert sum(shares) == Decimal(str(paid.json()["total_amount"])) == Decimal("199999.99")


async def test_cancelling_a_paid_order_refunds_it_and_keeps_the_sale(api, dish, db_session):
    await _open_shift(api)
    order = await _order(api, dish, payment_method="mixed", cash_amount=30000)
    r = await api("PATCH", f"/orders/{order['id']}/status", json={"status": "cancelled"})
    assert r.status_code == 200

    sale, refund = (
        (await db_session.execute(select(Payment).order_by(Payment.kind.desc()))).scalars().all()
    )
    assert (sale.kind, sale.total_amount) == (PaymentKind.SALE, 100000)
    assert refund.refund_of_id == sale.id
    assert (refund.cash_amount, refund.transfer_amount) == (-30000, -70000)

    drawer = await _drawer(api)
    assert float(drawer["cash_from_sales"]) == 30000
    assert float(drawer["cash_refunded"]) == 30000
    assert float(drawer["expected_cash"]) == float(drawer["expected_transfer"]) == 0
    assert (drawer["payment_count"], drawer["refund_count"]) == (1, 1)
    assert await _revenue(api) == (0, 0, 0, 0)

    # The refunded order is evidence for the books, so it cannot be deleted or re-edited.
    assert (await api("DELETE", f"/orders/{order['id']}")).json()["code"] == "order_has_payment"
    edit = await api("PATCH", f"/cashier/payments/{sale.id}", json={"payment_method": "cash"})
    assert edit.json()["code"] == "payment_has_refunds"


async def test_refunding_every_order_of_a_table_bill_returns_the_whole_bill(
    api, dish, test_table, db_session
):
    await _open_shift(api)
    orders = [await _order(api, dish, test_table) for _ in range(3)]
    await api(
        "PATCH",
        f"/tables/{test_table.id}/pay",
        json={"payment_method": "mixed", "cash_amount": 77777, "discount_type": "pct", "discount_value": 33},
    )
    for order in orders:
        r = await api("PATCH", f"/orders/{order['id']}/status", json={"status": "cancelled"})
        assert r.status_code == 200, r.text
    totals = (
        await db_session.execute(select(Payment.cash_amount, Payment.transfer_amount))
    ).all()
    assert (sum(t[0] for t in totals), sum(t[1] for t in totals)) == (0, 0)


async def test_refund_needs_an_open_shift(api, dish):
    await _open_shift(api)
    order = await _order(api, dish, payment_method="cash")
    await api("POST", "/cashier/shift/close", json={})
    r = await api("PATCH", f"/orders/{order['id']}/status", json={"status": "cancelled"})
    assert (r.status_code, r.json()["code"]) == (409, "no_open_shift")


async def test_refund_counts_on_the_day_it_is_given_back(api, dish, db_session):
    await _open_shift(api)
    order = await _order(api, dish, payment_method="cash")
    row = (await db_session.execute(select(Order))).scalar_one()
    row.paid_at = datetime.now(UTC) - timedelta(days=1)
    await db_session.flush()
    await api("PATCH", f"/orders/{order['id']}/status", json={"status": "cancelled"})

    today = shop_today()
    yesterday = today - timedelta(days=1)
    r = await api("GET", f"/dashboard/summary?date_from={yesterday}&date_to={today}")
    daily = {d["date"]: float(d["revenue"]) for d in r.json()["daily_revenue"]}
    assert daily == {str(yesterday): 100000, str(today): -100000}


async def test_discount_on_a_paid_order_updates_the_payment(api, dish):
    await _open_shift(api)
    order = await _order(api, dish, payment_method="mixed", cash_amount=40000)
    r = await api(
        "PATCH", f"/orders/{order['id']}/discount", json={"discount_type": "fixed", "discount_value": 30000}
    )
    assert float(r.json()["total"]) == 70000
    payment = (await api("GET", f"/orders/{order['id']}/payment")).json()
    assert float(payment["total_amount"]) == 70000
    assert (float(payment["cash_amount"]), float(payment["transfer_amount"])) == (28000, 42000)
    assert await _revenue(api) == (70000, 70000, 70000, 70000)


async def test_fully_discounted_bill_can_be_closed(api, dish):
    await _open_shift(api)
    order = await _order(
        api, dish, discount_type="percent", discount_value=100, payment_method="cash"
    )
    assert order["status"] == "completed"
    assert float(order["paid_amount"]) == 0


async def test_paying_a_table_twice_is_rejected(api, dish, test_table):
    await _open_shift(api)
    await _order(api, dish, test_table)
    body = {"payment_method": "cash"}
    assert (await api("PATCH", f"/tables/{test_table.id}/pay", json=body)).status_code == 200
    second = await api("PATCH", f"/tables/{test_table.id}/pay", json=body)
    assert second.json()["code"] == "no_billable_orders"


async def test_only_one_shift_can_be_open(api):
    await _open_shift(api)
    r = await api("POST", "/cashier/shift/open", json={"opening_cash": 0, "opening_transfer": 0})
    assert (r.status_code, r.json()["code"]) == (409, "shift_already_open")


async def test_early_morning_order_belongs_to_the_local_day(api, dish, test_table, db_session):
    """02:00 in Vietnam is still the previous day in UTC."""
    await _order(api, dish, test_table)
    row = (await db_session.execute(select(Order))).scalar_one()
    row.created_at = datetime(2026, 3, 2, 2, 0, tzinfo=shop_tz())
    await db_session.flush()

    async def count(day):
        return (await api("GET", f"/orders?date_from={day}&date_to={day}")).json()["total"]

    assert await count("2026-03-02") == 1
    assert await count("2026-03-01") == 0


async def test_payment_is_refused_when_the_bill_grew_on_screen(api, dish, test_table):
    await _open_shift(api)
    await _order(api, dish, test_table)
    await _order(api, dish, test_table)
    body = {"payment_method": "cash", "expected_total": 100000}
    r = await api("PATCH", f"/tables/{test_table.id}/pay", json=body)
    assert (r.status_code, r.json()["code"]) == (409, "bill_changed")
    body["expected_total"] = 200000
    assert (await api("PATCH", f"/tables/{test_table.id}/pay", json=body)).status_code == 200


async def test_editing_keeps_dishes_already_served(api, dish, test_table):
    order = await _order(api, dish, test_table)
    url = f"/orders/{order['id']}"
    line = {"item_id": str(dish.id), "qty": 3}
    await api("PATCH", f"{url}/items", json={"details": [line]})
    await api("PATCH", f"{url}/status", json={"status": "in_progress"})
    await api("PATCH", f"{url}/serve-item", json={"item_id": str(dish.id), "qty": 2})
    edited = (await api("PATCH", f"{url}/items", json={"details": [line | {"qty": 4}]})).json()
    assert [(d["qty"], d["served_qty"]) for d in edited["details"]] == [(4, 2)]

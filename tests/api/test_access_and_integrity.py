"""Permissions, account safety and data integrity regressions."""
import uuid
from decimal import Decimal

import pytest
from sqlalchemy import delete, func, select

from app.core.enums import UserRole
from app.core.permissions import Permission
from app.core.rate_limit import login_limiter
from app.modules.auth.models import User
from app.modules.inventory.models import StockItem
from app.modules.inventory.schemas import StockEntryCreate
from app.modules.inventory.service import InventoryService
from app.modules.menu.schemas import CategoryCreate, MenuItemCreate
from app.modules.menu.service import MenuService
from app.modules.payroll.models import StaffProfile
from app.modules.rbac.models import RolePermission
from app.modules.rbac.service import RBACService
from app.modules.recipes.models import RecipeItem
from app.modules.recipes.service import RecipeService
from app.modules.sop.models import SOPCategory, SOPCompletion, SOPTask


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


async def _dish_with_ingredient(db, *, stock=10, default_price=1000):
    menu = MenuService(db)
    category = await menu.create_category(CategoryCreate(name=f"C-{uuid.uuid4().hex[:6]}"))
    dish = await menu.create_item(
        MenuItemCreate(
            name="Dish", price=Decimal("50000"), category_id=category.id,
            prep_complexity="hard", prep_minutes=15,
        )
    )
    ingredient = StockItem(name=f"S-{uuid.uuid4().hex[:6]}", unit="kg", default_unit_price=default_price)
    db.add(ingredient)
    await db.flush()
    await InventoryService(db).add_entry(
        ingredient.id, StockEntryCreate(quantity=stock, unit_price=5000), created_by="staff"
    )
    db.add(RecipeItem(menu_item_id=dish.id, stock_item_id=ingredient.id, quantity=Decimal("1")))
    await db.flush()
    return dish, ingredient


async def _dine_in(client, token, dish, table, qty=1):
    return await client.post(
        "/api/v1/orders",
        json={"table_id": str(table.id), "details": [{"item_id": str(dish.id), "qty": qty}]},
        headers=_auth(token),
    )


# ── RBAC ──────────────────────────────────────────────────────────────────────


async def test_removed_permission_stays_removed_after_restart(db_session):
    await db_session.execute(
        delete(RolePermission).where(
            RolePermission.role_name == "waiter", RolePermission.permission == Permission.TABLES_PAY
        )
    )
    await RBACService(db_session).seed_defaults()
    assert Permission.TABLES_PAY not in await RBACService(db_session).get_role_permissions("waiter")


async def test_superadmin_regains_every_permission_and_cannot_be_edited(
    client, superadmin_token, db_session
):
    await db_session.execute(delete(RolePermission).where(RolePermission.role_name == "superadmin"))
    await RBACService(db_session).seed_defaults()
    granted = await RBACService(db_session).get_role_permissions("superadmin")
    assert set(granted) == {p.value for p in Permission}

    r = await client.put(
        "/api/v1/roles/superadmin/permissions", json={"permissions": []}, headers=_auth(superadmin_token)
    )
    assert r.json()["code"] == "superadmin_permissions_locked"


async def test_kitchen_reports_ready_but_cannot_create_orders(
    client, kitchen_token, waiter_token, db_session, test_table
):
    dish, _ = await _dish_with_ingredient(db_session)
    assert (await _dine_in(client, kitchen_token, dish, test_table)).status_code == 403

    order = (await _dine_in(client, waiter_token, dish, test_table)).json()
    for status in ("in_progress", "delivered"):
        r = await client.patch(
            f"/api/v1/orders/{order['id']}/status", json={"status": status}, headers=_auth(kitchen_token)
        )
        assert r.status_code == 200, r.text


# ── Accounts ──────────────────────────────────────────────────────────────────


async def test_reject_does_not_delete_an_approved_account(client, superadmin_token, admin_user, db_session):
    r = await client.post(f"/api/v1/auth/reject/{admin_user.id}", headers=_auth(superadmin_token))
    assert (r.status_code, r.json()["code"]) == (409, "user_already_approved")
    assert await db_session.get(User, admin_user.id) is not None


async def test_only_superadmin_can_reset_a_superadmin(client, admin_token, superadmin_user, db_session):
    db_session.add(RolePermission(role_name="admin", permission=Permission.USERS_MANAGE))
    await db_session.flush()
    r = await client.post(
        f"/api/v1/auth/users/{superadmin_user.id}/reset-token", headers=_auth(admin_token)
    )
    assert (r.status_code, r.json()["code"]) == (403, "cannot_reset_superadmin")


async def test_repeated_failed_logins_are_throttled(client, waiter_user):
    async def attempt(password):
        return await client.post(
            "/api/v1/auth/token", data={"username": waiter_user.email, "password": password}
        )

    try:
        for _ in range(10):
            assert (await attempt("wrong")).status_code == 401
        assert (await attempt("testpassword")).status_code == 429
    finally:
        login_limiter._failures.clear()


async def test_login_cookie_is_httponly_and_logout_ends_the_session(client, waiter_user):
    r = await client.post(
        "/api/v1/auth/token", data={"username": waiter_user.email, "password": "testpassword"}
    )
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    assert (await client.get("/api/v1/auth/me")).json()["email"] == waiter_user.email

    await client.post("/api/v1/auth/logout")
    assert (await client.get("/api/v1/auth/me")).status_code == 401


async def test_payroll_without_permission_is_403(client, kitchen_token, db_session):
    await db_session.execute(delete(RolePermission).where(RolePermission.role_name == "kitchen"))
    r = await client.get("/api/v1/payroll/staff", headers=_auth(kitchen_token))
    assert r.status_code == 403


# ── Stock & recipes ───────────────────────────────────────────────────────────


async def test_cancelled_order_does_not_change_recipe_cost(client, manager_token, db_session, test_table):
    dish, _ = await _dish_with_ingredient(db_session)
    order = (await _dine_in(client, manager_token, dish, test_table)).json()
    await client.patch(
        f"/api/v1/orders/{order['id']}/status", json={"status": "cancelled"}, headers=_auth(manager_token)
    )
    assert (await RecipeService(db_session).get_recipe_cost(dish.id)).total_cost == 5000


async def test_edit_can_reuse_stock_the_order_already_holds(client, manager_token, db_session, test_table):
    dish, ingredient = await _dish_with_ingredient(db_session, stock=5)
    order = (await _dine_in(client, manager_token, dish, test_table, qty=4)).json()
    r = await client.patch(
        f"/api/v1/orders/{order['id']}/items",
        json={"details": [{"item_id": str(dish.id), "qty": 5}]},
        headers=_auth(manager_token),
    )
    assert r.status_code == 200, r.text
    await db_session.refresh(ingredient)
    assert float(ingredient.current_quantity) == 0


async def test_ingredient_in_a_recipe_cannot_be_deleted(client, manager_token, db_session):
    _, ingredient = await _dish_with_ingredient(db_session)
    r = await client.delete(f"/api/v1/inventory/items/{ingredient.id}", headers=_auth(manager_token))
    assert (r.status_code, r.json()["code"]) == (409, "stock_item_in_recipe")
    assert "Dish" in r.json()["error"]


async def test_duplicate_recipe_ingredient_is_a_clear_error(client, manager_token, db_session):
    dish, ingredient = await _dish_with_ingredient(db_session)
    line = {"stock_item_id": str(ingredient.id), "quantity": 1}
    r = await client.put(
        f"/api/v1/recipes/{dish.id}", json={"ingredients": [line, line]}, headers=_auth(manager_token)
    )
    assert (r.status_code, r.json()["code"]) == (422, "recipe_duplicate_ingredient")


async def test_optional_menu_fields_can_be_cleared(client, manager_token, db_session):
    dish, _ = await _dish_with_ingredient(db_session)
    r = await client.patch(
        f"/api/v1/menu/items/{dish.id}",
        json={"prep_complexity": None, "prep_minutes": None, "name": None},
        headers=_auth(manager_token),
    )
    body = r.json()
    assert (body["prep_complexity"], body["prep_minutes"], body["name"]) == (None, None, "Dish")


# ── SOP & payroll ─────────────────────────────────────────────────────────────


async def test_completing_a_task_twice_counts_once(client, waiter_token, db_session):
    category = SOPCategory(name=f"SOP-{uuid.uuid4().hex[:6]}", allowed_roles=["waiter"])
    db_session.add(category)
    await db_session.flush()
    task = SOPTask(title="Open", category_id=category.id, steps=[])
    db_session.add(task)
    await db_session.flush()
    for _ in range(2):
        r = await client.patch(f"/api/v1/sop/tasks/{task.id}/complete", headers=_auth(waiter_token))
        assert r.status_code == 204
    count = await db_session.scalar(
        select(func.count(SOPCompletion.id)).where(SOPCompletion.task_id == task.id)
    )
    assert count == 1


async def test_confirmed_payslip_is_frozen(client, superadmin_token, waiter_user, db_session):
    profile = StaffProfile(user_id=waiter_user.id, monthly_base_salary=5_000_000)
    db_session.add(profile)
    await db_session.flush()
    r = await client.post(
        f"/api/v1/payroll/breakdown/2026/3/{waiter_user.id}/confirm", headers=_auth(superadmin_token)
    )
    assert r.status_code == 200, r.text

    profile.monthly_base_salary = 9_000_000
    await db_session.flush()

    async def net(month):
        rows = (
            await client.get(f"/api/v1/payroll/breakdown/2026/{month}", headers=_auth(superadmin_token))
        ).json()
        return next(row["net"] for row in rows if row["user_id"] == str(waiter_user.id))

    assert await net(3) == 5_000_000
    assert await net(4) == 9_000_000


@pytest.mark.parametrize("kind", ["gift", ""])
async def test_unknown_adjustment_type_is_rejected(client, superadmin_token, waiter_user, kind):
    r = await client.post(
        "/api/v1/payroll/adjustments/2026/3",
        json={"user_id": str(waiter_user.id), "adj_type": kind, "amount": 1},
        headers=_auth(superadmin_token),
    )
    assert r.status_code == 422


def test_role_enum_matches_seeded_roles():
    from app.core.permissions import DEFAULT_ROLE_PERMISSIONS

    assert set(DEFAULT_ROLE_PERMISSIONS) == {role.value for role in UserRole}

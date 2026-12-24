"""Custom roles are selectable at registration and role change; superadmin / unknown roles are not."""


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


async def _create_role(client, superadmin_token, name):
    r = await client.post("/api/v1/roles", json={"name": name}, headers=_auth(superadmin_token))
    assert r.status_code == 201, r.text


async def test_assignable_roles_public_and_includes_custom(client, superadmin_token):
    await _create_role(client, superadmin_token, "cashier")
    r = await client.get("/api/v1/roles/assignable")
    assert r.status_code == 200
    names = r.json()
    assert "cashier" in names
    assert "waiter" in names
    assert "superadmin" not in names


async def test_register_with_custom_role(client, superadmin_token):
    await _create_role(client, superadmin_token, "cashier")
    r = await client.post(
        "/api/v1/auth/register",
        json={"email": "c@shop.com", "full_name": "Cashier One", "password": "password1", "role": "cashier"},
    )
    assert r.status_code == 201, r.text
    assert r.json()["role"] == "cashier"


async def test_register_rejects_superadmin_and_unknown(client):
    for role in ("superadmin", "nope"):
        r = await client.post(
            "/api/v1/auth/register",
            json={"email": f"{role}@shop.com", "full_name": "Bad Role", "password": "password1", "role": role},
        )
        assert r.status_code == 422, r.text


async def test_change_role_to_custom_and_reject_unknown(client, superadmin_token, waiter_user):
    await _create_role(client, superadmin_token, "cashier")
    r = await client.patch(
        f"/api/v1/auth/users/{waiter_user.id}/role",
        json={"role": "cashier"},
        headers=_auth(superadmin_token),
    )
    assert r.status_code == 200, r.text
    assert r.json()["role"] == "cashier"

    r = await client.patch(
        f"/api/v1/auth/users/{waiter_user.id}/role",
        json={"role": "nope"},
        headers=_auth(superadmin_token),
    )
    assert r.status_code == 422
    assert r.json()["code"] == "invalid_role"

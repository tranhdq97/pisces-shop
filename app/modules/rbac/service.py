from __future__ import annotations

from collections import defaultdict

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import UserRole
from app.core.exceptions import AppException
from app.core.permissions import ALL_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS
from app.modules.rbac.models import Role, RolePermission
from app.modules.rbac.schemas import AssignPermissionsPayload, RoleCreate


class RBACService:
    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    # ── Permissions ─────────────────────────────────────────────────────────────

    async def get_role_permissions(self, role_name: str) -> list[str]:
        result = await self._db.execute(
            select(RolePermission.permission).where(RolePermission.role_name == role_name)
        )
        return list(result.scalars().all())

    async def permissions_by_role(self) -> dict[str, list[str]]:
        result = await self._db.execute(select(RolePermission.role_name, RolePermission.permission))
        by_role: dict[str, list[str]] = defaultdict(list)
        for role_name, permission in result:
            by_role[role_name].append(permission)
        return by_role

    # ── Roles CRUD ───────────────────────────────────────────────────────────────

    async def list_roles(self) -> list[Role]:
        result = await self._db.execute(select(Role).order_by(Role.name))
        return list(result.scalars().all())

    async def list_assignable_role_names(self) -> list[str]:
        """Roles a user can register as or be moved to (everything except superadmin)."""
        result = await self._db.execute(
            select(Role.name).where(Role.name != "superadmin").order_by(Role.name)
        )
        return list(result.scalars().all())

    async def ensure_assignable_role(self, name: str) -> None:
        if name not in await self.list_assignable_role_names():
            raise AppException(
                status_code=422,
                detail=f"Role '{name}' does not exist or cannot be assigned.",
                code="invalid_role",
            )

    async def get_role(self, name: str) -> Role:
        result = await self._db.execute(select(Role).where(Role.name == name))
        role = result.scalar_one_or_none()
        if role is None:
            raise AppException(status_code=404, detail=f"Role '{name}' not found.", code="role_not_found")
        return role

    async def create_role(self, payload: RoleCreate) -> Role:
        existing = await self._db.execute(select(Role).where(Role.name == payload.name))
        if existing.scalar_one_or_none() is not None:
            raise AppException(status_code=409, detail=f"Role '{payload.name}' already exists.", code="role_name_exists")
        role = Role(name=payload.name, description=payload.description, is_system=False)
        self._db.add(role)
        await self._db.flush()
        await self._db.refresh(role)
        return role

    async def assign_permissions(self, role_name: str, payload: AssignPermissionsPayload) -> Role:
        role = await self.get_role(role_name)
        if role_name == UserRole.SUPERADMIN:
            raise AppException(
                status_code=409,
                detail="The superadmin role always has every permission.",
                code="superadmin_permissions_locked",
            )
        invalid = [p for p in payload.permissions if p not in ALL_PERMISSIONS]
        if invalid:
            raise AppException(status_code=422, detail=f"Unknown permissions: {invalid}", code="unknown_permissions")
        await self._db.execute(
            delete(RolePermission).where(RolePermission.role_name == role_name)
        )
        for perm in set(payload.permissions):
            self._db.add(RolePermission(role_name=role_name, permission=perm))
        await self._db.flush()
        await self._db.refresh(role)
        return role

    async def delete_role(self, role_name: str) -> None:
        role = await self.get_role(role_name)
        if role.is_system:
            raise AppException(status_code=403, detail="System roles cannot be deleted.", code="system_role_protected")
        await self._db.delete(role)
        await self._db.flush()

    # ── Seeding ──────────────────────────────────────────────────────────────────

    async def seed_defaults(self) -> None:
        """Create missing built-in roles with their default permissions.

        Existing roles are left alone, so permissions removed in the UI stay removed after a
        restart. Superadmin is the exception: it always gets every permission. To give a new
        permission to other existing roles, add it in a migration.
        """
        existing_roles = set((await self._db.execute(select(Role.name))).scalars().all())
        for role_name, permissions in DEFAULT_ROLE_PERMISSIONS.items():
            is_new = role_name not in existing_roles
            if is_new:
                self._db.add(Role(name=role_name, is_system=True))
                await self._db.flush()
            if is_new or role_name == UserRole.SUPERADMIN:
                granted = set(await self.get_role_permissions(role_name))
                self._db.add_all(
                    RolePermission(role_name=role_name, permission=permission)
                    for permission in permissions
                    if permission not in granted
                )
        await self._db.flush()

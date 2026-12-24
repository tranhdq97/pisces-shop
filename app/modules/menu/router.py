import uuid

from fastapi import APIRouter, Depends, File, Query, Response, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Permission
from app.core.security import require_approved_user, require_permission
from app.modules.menu.schemas import (
    CategoryCreate,
    CategoryRead,
    CategoryUpdate,
    MenuItemCreate,
    MenuItemRead,
    MenuItemUpdate,
)
from app.modules.menu.service import MAX_ITEM_IMAGE_BYTES, MenuService
from app.modules.recipes.availability import max_orderable_qty_by_menu_item

router = APIRouter(prefix="/menu", tags=["Menu"])

_menu_edit = Depends(require_permission(Permission.MENU_EDIT))


# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------

@router.post(
    "/categories",
    response_model=CategoryRead,
    status_code=status.HTTP_201_CREATED,
    dependencies=[_menu_edit],
)
async def create_category(
    payload: CategoryCreate,
    db: AsyncSession = Depends(get_db),
) -> CategoryRead:
    service = MenuService(db)
    category = await service.create_category(payload)
    return CategoryRead.model_validate(category)


@router.get("/categories", response_model=list[CategoryRead])
async def list_categories(
    db: AsyncSession = Depends(get_db),
    _=Depends(require_approved_user),
) -> list[CategoryRead]:
    service = MenuService(db)
    categories = await service.list_categories()
    return [CategoryRead.model_validate(c) for c in categories]


@router.patch(
    "/categories/{category_id}",
    response_model=CategoryRead,
    dependencies=[_menu_edit],
)
async def update_category(
    category_id: uuid.UUID,
    payload: CategoryUpdate,
    db: AsyncSession = Depends(get_db),
) -> CategoryRead:
    service = MenuService(db)
    category = await service.update_category(category_id, payload)
    return CategoryRead.model_validate(category)


@router.delete(
    "/categories/{category_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[_menu_edit],
)
async def delete_category(
    category_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> None:
    service = MenuService(db)
    await service.delete_category(category_id)


# ---------------------------------------------------------------------------
# Menu items
# ---------------------------------------------------------------------------

@router.post(
    "/items",
    response_model=MenuItemRead,
    status_code=status.HTTP_201_CREATED,
    dependencies=[_menu_edit],
)
async def create_item(
    payload: MenuItemCreate,
    db: AsyncSession = Depends(get_db),
) -> MenuItemRead:
    service = MenuService(db)
    item = await service.create_item(payload)
    return MenuItemRead.model_validate(item)


@router.get("/items", response_model=list[MenuItemRead])
async def list_items(
    available_only: bool = Query(default=False),
    db: AsyncSession = Depends(get_db),
    _=Depends(require_approved_user),
) -> list[MenuItemRead]:
    service = MenuService(db)
    items = await service.list_items(available_only=available_only)
    max_map = await max_orderable_qty_by_menu_item(db, [i.id for i in items])
    out: list[MenuItemRead] = []
    for i in items:
        mx = max_map.get(i.id)
        out.append(
            MenuItemRead.model_validate(i).model_copy(
                update={"max_orderable_qty": mx, "ingredients_available": mx is None or mx >= 1}
            )
        )
    return out


@router.patch(
    "/items/{item_id}",
    response_model=MenuItemRead,
    dependencies=[_menu_edit],
)
async def update_item(
    item_id: uuid.UUID,
    payload: MenuItemUpdate,
    db: AsyncSession = Depends(get_db),
) -> MenuItemRead:
    service = MenuService(db)
    item = await service.update_item(item_id, payload)
    return MenuItemRead.model_validate(item)


@router.patch(
    "/items/{item_id}/availability",
    response_model=MenuItemRead,
    dependencies=[_menu_edit],
)
async def toggle_availability(
    item_id: uuid.UUID,
    available: bool = Query(...),
    db: AsyncSession = Depends(get_db),
) -> MenuItemRead:
    service = MenuService(db)
    item = await service.toggle_availability(item_id, available)
    return MenuItemRead.model_validate(item)


@router.put(
    "/items/{item_id}/image",
    response_model=MenuItemRead,
    dependencies=[_menu_edit],
)
async def upload_item_image(
    item_id: uuid.UUID,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
) -> MenuItemRead:
    """Store a small thumbnail (client resizes first; server caps size and checks format)."""
    raw = await file.read(MAX_ITEM_IMAGE_BYTES + 1)
    item = await MenuService(db).set_item_image(item_id, raw)
    return MenuItemRead.model_validate(item)


@router.delete(
    "/items/{item_id}/image",
    response_model=MenuItemRead,
    dependencies=[_menu_edit],
)
async def delete_item_image(
    item_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> MenuItemRead:
    item = await MenuService(db).clear_item_image(item_id)
    return MenuItemRead.model_validate(item)


@router.get("/items/{item_id}/image")
async def get_item_image(
    item_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Public so plain <img> tags work; URLs carry ?v=<timestamp> so the cache can be immutable."""
    data, mime = await MenuService(db).get_item_image(item_id)
    return Response(
        content=data,
        media_type=mime,
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@router.delete(
    "/items/{item_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[_menu_edit],
)
async def delete_item(
    item_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> None:
    service = MenuService(db)
    await service.delete_item(item_id)

import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import Depends, Request, Response
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import AppException

_pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
# Browsers authenticate with the cookie; scripts and /docs may send the same JWT as a Bearer token.
_oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/token", auto_error=False)
SESSION_COOKIE = "pisces_token"


# ---------------------------------------------------------------------------
# Password helpers
# ---------------------------------------------------------------------------

def hash_password(plain: str) -> str:
    return _pwd_context.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    return _pwd_context.verify(plain, hashed)


# ---------------------------------------------------------------------------
# JWT helpers
# ---------------------------------------------------------------------------

def create_access_token(subject: str | uuid.UUID, role: str) -> str:
    """
    Encodes user id (sub) and role into a signed JWT.
    Role is embedded so route guards can check permissions without
    an extra DB round-trip on every request.
    """
    expire = datetime.now(UTC) + timedelta(
        minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )
    payload = {"sub": str(subject), "role": role, "exp": expire}
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


# ---------------------------------------------------------------------------
# Session cookie — HttpOnly keeps the JWT out of reach of page scripts, and
# SameSite=Strict means no other site can make the browser send it (no CSRF).
# ---------------------------------------------------------------------------

def set_session_cookie(request: Request, response: Response, token: str) -> None:
    forwarded = request.headers.get("x-forwarded-proto", request.url.scheme)
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        httponly=True,
        samesite="strict",
        secure=forwarded.split(",")[0].strip() == "https",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(SESSION_COOKIE, httponly=True, samesite="strict")


# ---------------------------------------------------------------------------
# FastAPI dependency — get_current_user
# ---------------------------------------------------------------------------

async def get_current_user(
    request: Request,
    bearer: Annotated[str | None, Depends(_oauth2_scheme)],
    db: AsyncSession = Depends(get_db),
):
    """
    Validates the JWT (Bearer header or session cookie), looks up the user, and returns the ORM object.
    Import lazily inside function to avoid circular imports with auth.models.
    """
    from app.modules.auth.models import User  # noqa: PLC0415

    credentials_exc = AppException(status_code=401, detail="Could not validate credentials.")
    token = bearer or request.cookies.get(SESSION_COOKIE)
    if not token:
        raise credentials_exc
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id: str | None = payload.get("sub")
        if user_id is None:
            raise credentials_exc
    except JWTError as err:
        raise credentials_exc from err

    result = await db.execute(select(User).where(User.id == uuid.UUID(user_id)))
    user = result.scalar_one_or_none()
    if user is None or not user.is_active:
        raise credentials_exc

    from app.core.request_context import set_request_user  # noqa: PLC0415
    set_request_user(user.id)

    return user


async def require_approved_user(
    current_user=Depends(get_current_user),
):
    """Reject users still awaiting admin approval (training / SOP-only accounts)."""
    if not current_user.is_approved:
        raise AppException(
            status_code=403,
            detail="Account pending approval. You can only access SOP materials until an administrator approves your registration.",
            code="account_pending_readonly",
        )
    return current_user


def require_any_permission(*permissions: str):
    """Guard passing when the user's role holds at least one of the given RBAC permissions."""

    async def _guard(
        current_user=Depends(require_approved_user),
        db: AsyncSession = Depends(get_db),
    ):
        from app.modules.rbac.service import RBACService  # noqa: PLC0415

        granted = await RBACService(db).get_role_permissions(current_user.role)
        if not any(permission in granted for permission in permissions):
            raise AppException(status_code=403, detail="Insufficient permissions.", code="insufficient_permissions")
        return current_user

    return _guard


def require_permission(permission: str):
    """
    Guard for one RBAC permission. Usage:
        @router.post("...", dependencies=[Depends(require_permission("menu.edit"))])
    """
    return require_any_permission(permission)


def require_roles(*roles: str):
    """Legacy role guard — prefer require_permission for new code."""
    async def _guard(current_user=Depends(require_approved_user)):
        if current_user.role not in roles:
            raise AppException(status_code=403, detail="Insufficient permissions.", code="insufficient_permissions")
        return current_user

    return _guard

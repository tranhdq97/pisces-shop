import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, model_validator

from typing import Self

from app.core.enums import PriceTier, UserRole


class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=100)
    password: str = Field(..., min_length=8)
    role: str = "waiter"


class UserRead(BaseModel):
    id: uuid.UUID
    email: EmailStr
    full_name: str
    role: str
    is_active: bool
    is_approved: bool
    price_tier: PriceTier = PriceTier.RETAIL
    # True when the user may choose wholesale at order time (wholesale tier or superadmin).
    can_sell_wholesale: bool = False
    permissions: list[str] = []
    created_at: datetime

    model_config = {"from_attributes": True}

    @model_validator(mode="after")
    def _derive_sell_wholesale(self) -> Self:
        object.__setattr__(
            self,
            "can_sell_wholesale",
            self.price_tier == PriceTier.WHOLESALE or self.role == UserRole.SUPERADMIN,
        )
        return self


class RegistrationRead(BaseModel):
    """Minimal view of a pending registration — shown to superadmin during approval."""

    id: uuid.UUID
    email: EmailStr
    full_name: str
    role: str
    created_at: datetime

    model_config = {"from_attributes": True}


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserRoleUpdate(BaseModel):
    role: str = Field(..., min_length=1)


class UserActiveUpdate(BaseModel):
    is_active: bool


class UserPriceTierUpdate(BaseModel):
    price_tier: PriceTier


class ResetTokenRead(BaseModel):
    token: str
    expires_in_minutes: int = 30


class PasswordResetRequest(BaseModel):
    email: EmailStr
    token: str = Field(..., min_length=8, max_length=8)
    new_password: str = Field(..., min_length=8)

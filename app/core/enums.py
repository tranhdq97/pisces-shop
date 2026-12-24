from enum import StrEnum


class UserRole(StrEnum):
    SUPERADMIN = "superadmin"
    ADMIN = "admin"
    MANAGER = "manager"
    WAITER = "waiter"
    KITCHEN = "kitchen"


class PriceTier(StrEnum):
    RETAIL = "retail"
    WHOLESALE = "wholesale"

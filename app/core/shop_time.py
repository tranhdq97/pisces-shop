"""Shop-local calendar days.

Timestamps are stored in UTC, but every "day" the staff picks (reports, order filters,
SOP checklists) means a day in the shop's timezone.
"""

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import ColumnElement, Date, func, literal_column

from app.core.config import settings


def shop_tz() -> ZoneInfo:
    return ZoneInfo(settings.SHOP_TIMEZONE)


def shop_today() -> date:
    return datetime.now(shop_tz()).date()


def to_shop_time(value: datetime) -> datetime:
    return value.astimezone(shop_tz())


def day_start(day: date) -> datetime:
    """First instant of a shop-local day."""
    return datetime.combine(day, time.min, tzinfo=shop_tz())


def within_days(column, date_from: date | None, date_to: date | None) -> list[ColumnElement[bool]]:
    """Conditions keeping `column` inside [date_from, date_to]. Plain ranges, so indexes apply."""
    conditions = []
    if date_from is not None:
        conditions.append(column >= day_start(date_from))
    if date_to is not None:
        conditions.append(column < day_start(date_to + timedelta(days=1)))
    return conditions


def local_day(column) -> ColumnElement[date]:
    """SQL expression: shop-local calendar day of a timestamptz column."""
    # Literal (not bound) so the same expression matches in SELECT and GROUP BY.
    # ZoneInfo rejects anything that is not a real timezone name.
    zone = literal_column(f"'{shop_tz().key}'")
    return func.date(func.timezone(zone, column), type_=Date)

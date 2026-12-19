"""All dates and times in the app use the company timezone (APP_TIMEZONE).

Times are always taken from the server clock, never from the browser.
"""
from datetime import date, datetime
from zoneinfo import ZoneInfo

from app.config import get_settings


def now_local() -> datetime:
    """Current time in the company timezone (stored without tz info)."""
    tz = ZoneInfo(get_settings().app_timezone)
    return datetime.now(tz).replace(tzinfo=None, microsecond=0)


def today_local() -> date:
    return now_local().date()

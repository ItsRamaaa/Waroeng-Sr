# Time helpers. The restaurant runs on WIB (UTC+7), so all "today" and "hour" rules use WIB.
from datetime import datetime, timedelta, timezone

WIB = timezone(timedelta(hours=7))
SLOTS = ("pagi", "siang", "sore", "malam")


def wib_now() -> datetime:
    return datetime.now(WIB)


def wib_today() -> str:
    return wib_now().strftime("%Y-%m-%d")


def slot_of_hour(h: int) -> str:
    return "pagi" if h < 11 else "siang" if h < 14 else "sore" if h < 17 else "malam"


def period_now() -> str:
    return slot_of_hour(wib_now().hour)


def wib_hour_of(iso: str) -> int:
    return datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(WIB).hour

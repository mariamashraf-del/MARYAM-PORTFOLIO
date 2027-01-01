import os
from datetime import UTC, datetime, time
from zoneinfo import ZoneInfo


def need(name: str) -> str:
    value = os.environ.get(name, "")
    if not value:
        raise SystemExit(f"{name} is missing. See .env.example.")
    return value


CLINIC = {"ar": os.environ.get("CLINIC_AR", "عيادات ريحان"), "en": os.environ.get("CLINIC_EN", "Rayhan Clinics")}
ZONE = ZoneInfo(os.environ.get("TIME_ZONE", "Africa/Cairo"))
# No messages are sent between these hours. Equal times switch the pause off.
QUIET_FROM = time.fromisoformat(os.environ.get("QUIET_FROM", "21:00"))
QUIET_TO = time.fromisoformat(os.environ.get("QUIET_TO", "09:00"))
# The demo makes reply deadlines pass quickly. In real use a minute has 60 seconds.
MINUTE = float(os.environ.get("MINUTE_SECONDS", "60"))
DEMO = os.environ.get("DEMO") == "1"


def now() -> datetime:
    return datetime.now(UTC)

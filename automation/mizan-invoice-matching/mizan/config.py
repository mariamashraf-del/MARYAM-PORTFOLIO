import os
from decimal import Decimal


def need(name: str) -> str:
    if value := os.environ.get(name):
        return value
    raise SystemExit(f"{name} is missing. Run scripts/setup.py, or add it to .env.")


def number(name: str, default: str) -> Decimal:
    return Decimal(os.environ.get(name) or default)


DEMO = os.environ.get("DEMO") == "1"
TZ = os.environ.get("TIME_ZONE") or "Africa/Cairo"

OWN_TAX_NO = os.environ.get("OWN_TAX_NO") or "512-330-771"
ORDER_PATTERN = os.environ.get("ORDER_PATTERN") or r"PO-\d{4,}"

# The rules. All in EGP.
AUTO_LIMIT = number("AUTO_LIMIT", "20000")  # above this, a person approves even if everything fits
CLERK_LIMIT = number("CLERK_LIMIT", "50000")  # above this, only a manager can
PRICE_TOLERANCE = number("PRICE_TOLERANCE", "0.005")  # half a percent, for rounding
TAX_RATE = number("TAX_RATE", "0.14")

MAX_DAY_AI_CALLS = int(number("MAX_DAY_AI_CALLS", "300"))

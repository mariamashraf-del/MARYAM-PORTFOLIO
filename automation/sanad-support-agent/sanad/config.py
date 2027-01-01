import os


def need(name: str) -> str:
    if value := os.environ.get(name):
        return value
    raise SystemExit(f"{name} is missing. Run scripts/setup.py, or add it to .env.")


def number(name: str, default: float) -> float:
    return float(os.environ.get(name) or default)


DEMO = os.environ.get("DEMO") == "1"
TZ = os.environ.get("TIME_ZONE") or "Africa/Cairo"

# Limits for the agent. Past any of them, a person takes over.
MAX_MODEL_CALLS = int(number("MAX_MODEL_CALLS", 8))
MAX_CHAT_TOKENS = int(number("MAX_CHAT_TOKENS", 60_000))
MAX_DAY_TOKENS = int(number("MAX_DAY_TOKENS", 3_000_000))
MODEL_TIMEOUT = number("AI_TIMEOUT_SECONDS", 60)
# Price of a million tokens, only for the figures on the desk. Free models cost 0.
PRICE_IN, PRICE_OUT = number("AI_PRICE_IN", 0), number("AI_PRICE_OUT", 0)

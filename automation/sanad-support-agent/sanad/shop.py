"""The shop's order system. Every change carries a key, so asking twice changes nothing twice."""

import os

import httpx


class Down(Exception):
    """Worth trying again."""


class Refused(Exception):
    """The shop said no."""


_http = httpx.Client(timeout=10)


def _call(method: str, path: str, body: dict | None = None, key: str | None = None) -> dict | list | None:
    headers = {"Authorization": f"Bearer {os.environ['SHOP_TOKEN']}"} | ({"Idempotency-Key": key} if key else {})
    try:
        r = _http.request(method, os.environ["SHOP_URL"] + path, json=body, headers=headers)
    except httpx.HTTPError as e:
        raise Down(type(e).__name__) from e
    if r.status_code == 429 or r.status_code >= 500:
        raise Down(f"status {r.status_code}")
    if r.status_code == 404:
        return None
    if r.status_code >= 400:
        raise Refused(f"status {r.status_code}: {r.text[:200]}")
    try:
        return r.json()
    except ValueError as e:
        raise Down("an answer that is not JSON") from e


def customer_by_phone(phone: str) -> dict | None:
    return _call("GET", f"/customers/by-phone/{phone}")


def orders(customer: str) -> list[dict]:
    return _call("GET", f"/customers/{customer}/orders") or []


def order(customer: str, order_id: str) -> dict | None:
    """Someone else's order looks exactly like one that doesn't exist."""
    return next((o for o in orders(customer) if o["id"] == order_id), None)


def do(tool: str, order_id: str, args: dict, amount, key: str) -> dict:
    path, body = {
        "cancel_order": ("cancel", {}),
        "change_address": ("address", {"address": args.get("address")}),
        "refund_item": (
            "refunds",
            {"sku": args.get("sku"), "quantity": args.get("quantity"), "amount": str(amount), "reason": args.get("reason")},
        ),
    }[tool]
    result = _call("POST", f"/orders/{order_id}/{path}", body, key)
    if result is None:
        raise Refused("the order is gone")
    return result

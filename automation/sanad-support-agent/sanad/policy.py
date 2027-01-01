"""What may be done, and who has to agree. Plain functions: the model can't talk them into anything.

The same numbers are written in knowledge/, for customers. A test compares the two.
"""

from dataclasses import dataclass, field
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Literal

CHANGED_MIND_DAYS = 14
FAULT_DAYS = 30
AUTO_REFUND_LIMIT = Decimal(500)
AUTO_REFUNDS_EVERY_DAYS = 30
ACTIONS_PER_DAY = 3
AGENT_APPROVAL_LIMIT = Decimal(3000)

Reason = Literal["damaged", "wrong_item", "missing_item", "changed_mind"]


@dataclass(frozen=True)
class Decision:
    """deny: no. confirm: the customer's yes is enough. approve: the customer's yes, and then a colleague's."""

    kind: Literal["deny", "confirm", "approve"]
    why: str
    amount: Decimal | None = None
    facts: dict = field(default_factory=dict)


def refund(
    order: dict, sku: str, quantity: int, reason: Reason, now: datetime, last_refunds: list[datetime], actions_today: int
) -> Decision:
    line = next((i for i in order["items"] if i["sku"] == sku), None)
    if not line:
        return Decision("deny", "item_not_in_order", facts={"items": [i["sku"] for i in order["items"]]})
    left = line["quantity"] - sum(r["quantity"] for r in order["refunds"] if r["sku"] == sku)
    if left <= 0:
        return Decision("deny", "already_refunded")
    if not 1 <= quantity <= left:
        return Decision("deny", "quantity_too_high", facts={"possible": left})
    if order["status"] != "delivered" or not order.get("delivered_at"):
        return Decision(
            "deny",
            "not_delivered_yet",
            facts={"status": order["status"], "hint": "If the customer has it already, they mean another order."},
        )
    days = CHANGED_MIND_DAYS if reason == "changed_mind" else FAULT_DAYS
    if now - datetime.fromisoformat(order["delivered_at"]) > timedelta(days=days):
        return Decision("deny", "too_late", facts={"days_allowed": days, "delivered_at": order["delivered_at"][:10]})
    if reason == "changed_mind" and not line["returnable"]:
        return Decision("deny", "not_returnable")
    # The amount always comes from the order. The model can't name one.
    amount = Decimal(str(line["price"])) * quantity
    if reason == "changed_mind":
        return Decision("approve", "return_first", amount)
    if amount > AUTO_REFUND_LIMIT:
        return Decision("approve", "large_amount", amount)
    if any(now - at < timedelta(days=AUTO_REFUNDS_EVERY_DAYS) for at in last_refunds):
        return Decision("approve", "recent_refund", amount)
    if actions_today >= ACTIONS_PER_DAY:
        return Decision("approve", "many_requests", amount)
    return Decision("confirm", "small_amount", amount)


def cancel(order: dict, actions_today: int) -> Decision:
    if order["status"] == "cancelled":
        return Decision("deny", "already_cancelled")
    if order["status"] != "preparing":
        return Decision("deny", "already_shipped", facts={"status": order["status"]})
    amount = sum((Decimal(str(i["price"])) * i["quantity"] for i in order["items"]), Decimal(0))
    return (
        Decision("approve", "many_requests", amount) if actions_today >= ACTIONS_PER_DAY else Decision("confirm", "not_shipped_yet", amount)
    )


def address(order: dict, new: str, actions_today: int) -> Decision:
    if order["status"] != "preparing":
        return Decision("deny", "already_shipped", facts={"status": order["status"]})
    if len(new.split()) < 3 or not any(ch.isdigit() for ch in new):
        return Decision("deny", "address_incomplete", facts={"needed": "street, building number and area"})
    return Decision("approve", "many_requests") if actions_today >= ACTIONS_PER_DAY else Decision("confirm", "not_shipped_yet")


def may_approve(role: str, amount: Decimal | None) -> bool:
    return role == "lead" or (amount or Decimal(0)) <= AGENT_APPROVAL_LIMIT

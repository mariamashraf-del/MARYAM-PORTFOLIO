"""Compares an invoice with the order, the delivery, the supplier's record and earlier invoices. No AI here."""

import re
from dataclasses import dataclass
from decimal import Decimal

from rapidfuzz import fuzz

from . import config
from .values import cents, plain

ENOUGH, LEAD = 78, 6
# Nobody but a manager can accept these.
FOR_MANAGER = {"bank_changed", "duplicate", "maybe_duplicate", "over_clerk_limit"}
# These can't be accepted at all. They have to be solved first.
BLOCKING = {"missing", "supplier_unknown", "order_missing", "order_unknown", "order_other_supplier", "not_invoice", "unreadable"}


@dataclass
class Earlier:
    """An invoice from the same supplier that is approved or still open."""

    id: int
    number_key: str
    order_id: str | None
    total: Decimal | None
    approved: bool


def same_name(invoice: str, order: str) -> float:
    a, b = (re.sub(r"[^\w\s]", " ", plain(t)) for t in (invoice, order))
    a, b = (re.sub(r"(?<=\d)(?=[^\W\d])", " ", t) for t in (a, b))  # "750ml" and "750 ml"
    score, na, nb = fuzz.token_set_ratio(a, b), set(re.findall(r"\d+", a)), set(re.findall(r"\d+", b))
    if nb <= na:
        return score
    # "Cup 8 oz" and "Cup 12 oz" look alike, but are two things. A size that is left out only makes it less sure.
    return min(score, 55) if na else score - 5


def pair(lines: list[dict], order_lines: list[dict], aliases: dict[str, str]) -> list[dict]:
    """For every invoice line: the order line it belongs to, and how that was decided."""
    out: list[dict] = [{"sku": None, "how": None} for _ in lines]
    every = {o["sku"]: o for o in order_lines}
    for i, line in enumerate(lines):
        text = line["item"]["value"] or ""
        told = line.get("linked") or aliases.get(plain(text))
        code = told or next((s for s in every if re.search(rf"(?<![\w-]){re.escape(s)}(?![\w-])", text, re.I)), None)
        if code in every:
            out[i] = {"sku": code, "how": "person" if told else "code"}
    # First against the order lines that nothing belongs to yet, each once. Then the rest against all of them:
    # an item can be split over two lines of the invoice.
    for once in (True, False):
        free = every.keys() - {p["sku"] for p in out} if once else set(every)
        scores = [(_likeness(lines[i], every[s]), i, s) for i in range(len(lines)) if not out[i]["sku"] for s in free]
        scores.sort(key=lambda x: (-x[0], x[1]))
        for score, i, sku in scores:
            rival = max((t for t, j, other in scores if j == i and other != sku and other in free), default=0)
            if score >= ENOUGH and score - rival >= LEAD and not out[i]["sku"] and sku in free:
                out[i] = {"sku": sku, "how": "name"}
                if once:
                    free = free - {sku}
    return out


def _likeness(line: dict, o: dict) -> float:
    text, price = line["item"]["value"] or "", line["price"]["value"]
    close = price and abs(Decimal(price) - Decimal(o["price"])) <= Decimal(o["price"]) * config.PRICE_TOLERANCE
    return max(same_name(text, o["name_en"]), same_name(text, o["name_ar"])) + (4 if close else 0)


def check(
    doc: dict, supplier: dict | None, order: dict | None, earlier: list[Earlier], invoiced: dict[str, Decimal], aliases: dict[str, str]
) -> tuple[list[dict], list[dict]]:
    """Returns the differences, and the invoice lines next to what was ordered and received."""
    f = {k: v.get("value") for k, v in doc["fields"].items()}
    out: list[dict] = []

    def add(code: str, **data):
        out.append({"code": code} | {k: str(v) if isinstance(v, Decimal) else v for k, v in data.items()})

    if doc["kind"] != "invoice":
        add("not_invoice")
        return out, []
    gone = [n for n in ("number", "date", "net", "tax", "total") if not f.get(n)] + ([] if doc["lines"] else ["lines"])
    gone += [f"line {i + 1}" for i, x in enumerate(doc["lines"]) if not all(x[n]["value"] for n in ("quantity", "price", "amount"))]
    if gone:
        add("missing", fields=gone)

    # Who is it from?
    if not supplier:
        add("supplier_unknown", tax_no=f.get("tax_no"))
    else:
        if f.get("iban") and f["iban"] != supplier["iban"]:
            add("bank_changed", invoice=f["iban"], record=supplier["iban"])
        if doc.get("sender") and doc["sender"].lower() != supplier["email"].lower():
            add("other_sender", sender=doc["sender"], record=supplier["email"])
        for e in earlier:
            if doc["number_key"] and e.number_key == doc["number_key"]:
                add("duplicate", of=e.id, approved=e.approved)
            elif f.get("total") and e.total == Decimal(f["total"]) and e.order_id and e.order_id == f.get("order"):
                add("maybe_duplicate", of=e.id, approved=e.approved)

    # Does it add up?
    lines = [x for x in doc["lines"] if all(x[n]["value"] for n in ("quantity", "price", "amount"))]
    num = [{n: Decimal(x[n]["value"]) for n in ("quantity", "price", "amount")} for x in lines]
    for i, n in enumerate(num):
        if abs(cents(n["quantity"] * n["price"]) - n["amount"]) > Decimal("0.01"):
            add("line_sum", line=i, should=cents(n["quantity"] * n["price"]), invoice=n["amount"])
    if f.get("net") and num and len(num) == len(doc["lines"]) and sum(n["amount"] for n in num) != Decimal(f["net"]):
        add("net_sum", should=sum(n["amount"] for n in num), invoice=f["net"])
    if f.get("net") and f.get("tax"):
        tax = cents(Decimal(f["net"]) * config.TAX_RATE)
        if abs(tax - Decimal(f["tax"])) > Decimal("0.05"):  # some round every line
            add("tax_sum", should=tax, invoice=f["tax"])
        if f.get("total") and Decimal(f["net"]) + Decimal(f["tax"]) != Decimal(f["total"]):
            add("total_sum", should=Decimal(f["net"]) + Decimal(f["tax"]), invoice=f["total"])

    # Was it ordered, and did it arrive?
    table = [{"line": i, "sku": None} for i in range(len(doc["lines"]))]
    if not f.get("order"):
        add("order_missing")
    elif not order:
        add("order_unknown", order=f["order"])
    elif supplier and order["supplier"] != supplier["id"]:
        add("order_other_supplier", order=order["id"])
    else:
        invoiced = dict(invoiced)
        for i, p in enumerate(pair(doc["lines"], order["lines"], aliases)):
            x = doc["lines"][i]
            if not p["sku"]:
                add("not_ordered", line=i, item=x["item"]["value"])
                continue
            o = next(o for o in order["lines"] if o["sku"] == p["sku"])
            before = invoiced.get(o["sku"], Decimal(0))
            table[i] |= p | {
                "name_en": o["name_en"],
                "name_ar": o["name_ar"],
                "ordered": o["quantity"],
                "price_agreed": o["price"],
                "received": o["received"],
                "before": str(before),
            }
            if x["price"]["value"]:
                price, agreed = Decimal(x["price"]["value"]), Decimal(o["price"])
                if price > agreed * (1 + config.PRICE_TOLERANCE):
                    quantity = Decimal(x["quantity"]["value"] or 0)
                    add("price_high", line=i, should=agreed, invoice=price, difference=cents((price - agreed) * quantity))
            if x["quantity"]["value"]:
                quantity, left = Decimal(x["quantity"]["value"]), Decimal(o["received"]) - before
                invoiced[o["sku"]] = before + quantity
                if quantity > left:
                    over = cents((quantity - max(left, Decimal(0))) * Decimal(x["price"]["value"] or 0))
                    add(
                        "quantity_high",
                        line=i,
                        should=max(left, Decimal(0)),
                        invoice=quantity,
                        received=Decimal(o["received"]),
                        before=before,
                        difference=over,
                    )

    if f.get("total"):
        if Decimal(f["total"]) > config.CLERK_LIMIT:
            add("over_clerk_limit", limit=config.CLERK_LIMIT, invoice=f["total"])
        elif Decimal(f["total"]) > config.AUTO_LIMIT:
            add("over_auto_limit", limit=config.AUTO_LIMIT, invoice=f["total"])
        elif Decimal(f["total"]) <= 0:
            add("not_positive", invoice=f["total"])
    return out, table


def who_can(findings: list[dict]) -> str:
    """Who may approve: auto, clerk, manager or nobody."""
    codes = {x["code"] for x in findings}
    return "nobody" if codes & BLOCKING else "manager" if codes & FOR_MANAGER else "clerk" if codes else "auto"

"""The life of an invoice: read, checked, approved or sent to a person, and every decision about it."""

import base64
import json
import os
import re
from decimal import Decimal

from psycopg_pool import ConnectionPool

from . import config, finder, matching, outside, pointer, reader, texts
from .db import Conn, note
from .values import a_date, amounts, iban, key, plain

SHEET_HEAD = [
    "Invoice",
    "Number",
    "Supplier",
    "Order",
    "Invoice date",
    "Net",
    "VAT",
    "Total EGP",
    "Pay to (from our records)",
    "Approved by",
    "Approved at",
    "Accepted differences",
]


class No(Exception):
    """A request that the rules don't allow. The code goes to the page."""


def words_of(c: Conn, document: int) -> list[finder.Word]:
    pages = c.execute("select words from pages where document_id = %s order by n", [document]).fetchall()
    return finder.number_words(pages)


def read(pool: ConnectionPool, doc: dict) -> None:
    """First step: words, then fields. Saved before anything is compared."""
    try:
        pages = reader.read(bytes(doc["file"]))["pages"]
    except reader.Unreadable as e:
        with pool.connection() as c:
            c.execute(
                "update documents set status = 'read', read_at = now(), locked_until = null, tries = 0, run_at = now(), problem = %s where id = %s",
                [f"unreadable:{e}", doc["id"]],
            )
            note(c, doc["id"], "unreadable", {"reason": str(e)})
        return
    words = finder.number_words(pages)
    found = finder.find(words, config.OWN_TAX_NO, config.ORDER_PATTERN)
    asked = None
    if found["kind"] == "invoice" and finder.missing(found) and words:
        found, asked = ask_ai(pool, found, words)
    with pool.connection() as c:
        for n, p in enumerate(pages):
            c.execute(
                "insert into pages values (%s, %s, %s, %s, %s, %s) on conflict do nothing",
                [
                    doc["id"],
                    n,
                    base64.b64decode(p["image"]),
                    p["scanned"],
                    p["size"][1] / p["size"][0],
                    json.dumps(p["words"], ensure_ascii=False),
                ],
            )
        c.execute(
            "update documents set status = 'read', read_at = now(), locked_until = null, tries = 0, run_at = now(), problem = null, kind = %s, fields = %s, lines = %s where id = %s",
            [
                found["kind"],
                _json({n: f.json() for n, f in found["fields"].items()}),
                _json([{n: f.json() for n, f in x.items()} for x in found["lines"]]),
                doc["id"],
            ],
        )
        note(
            c,
            doc["id"],
            "read",
            {"pages": len(pages), "scanned": any(p["scanned"] for p in pages), "ai": asked, "missing": finder.missing(found)},
        )


def ask_ai(pool: ConnectionPool, found: dict, words: list) -> tuple[dict, str]:
    """Without AI the invoice isn't lost. A person clicks on the numbers instead."""
    if not os.environ.get("AI_URL"):
        return found, "off"
    with pool.connection() as c:
        if not c.execute(
            "insert into ai_use (day, calls) values (current_date, 1) on conflict (day) do update set calls = ai_use.calls + 1 where ai_use.calls < %s returning calls",
            [config.MAX_DAY_AI_CALLS],
        ).fetchone():
            return found, "limit"
    try:
        answer, tokens = pointer.ask(pointer.text_with_marks(words))
    except pointer.ModelDown:
        return found, "down"
    with pool.connection() as c:
        c.execute("update ai_use set tokens = tokens + %s where day = current_date", [tokens])
    return pointer.fill(found, words, answer, {config.OWN_TAX_NO}), "helped"


def _json(x) -> str:
    return json.dumps(x, ensure_ascii=False, default=str)


def facts(doc: dict) -> tuple[dict | None, dict | None]:
    """The supplier's record and the order, fresh from the ordering system."""
    f = doc["fields"]
    everyone = outside.suppliers()
    who = next((s for s in everyone if s["tax_no"] == (f.get("tax_no") or {}).get("value")), None)
    who = who or next((s for s in everyone if f.get("iban", {}).get("value") and s["iban"] == f["iban"]["value"]), None)
    number = (f.get("order") or {}).get("value")
    return who, outside.order(number) if number else None


def compare(c: Conn, doc: dict, supplier: dict | None, order: dict | None) -> tuple[list[dict], list[dict]]:
    """Call this with the locks held (see settle)."""
    if (doc["problem"] or "").startswith("unreadable"):
        return [{"code": "unreadable", "reason": doc["problem"].split(":")[1]}], []
    earlier, invoiced, aliases = [], {}, {}
    if supplier:
        rows = c.execute(
            "select id, number_key, order_id, total, status = 'approved' approved from documents where supplier_id = %s and id <> %s and status in ('needs_person', 'approved')",
            [supplier["id"], doc["id"]],
        ).fetchall()
        earlier = [matching.Earlier(**r) for r in rows]
        aliases = {r["name"]: r["sku"] for r in c.execute("select name, sku from aliases where supplier_id = %s", [supplier["id"]])}
    if order:
        for r in c.execute(
            "select lines from documents where order_id = %s and status = 'approved' and id <> %s", [order["id"], doc["id"]]
        ):
            for x in r["lines"]:
                if x.get("sku"):
                    invoiced[x["sku"]] = invoiced.get(x["sku"], Decimal(0)) + Decimal(x["quantity"]["value"])
    return matching.check(doc | {"number_key": _key(doc)}, supplier, order, earlier, invoiced, aliases)


def _key(doc: dict) -> str | None:
    number = (doc["fields"].get("number") or {}).get("value")
    return key(number) or None if number else None


def settle(c: Conn, document: int, supplier: dict | None, order: dict | None, staff: int | None = None) -> dict:
    """Second step: compares and saves. Invoices of one supplier or one order wait for each other here,
    so two copies can never both find that they are the first."""
    for lock in sorted({f"s {supplier['id']}"} if supplier else set()) + ([f"o {order['id']}"] if order else []):
        c.execute("select pg_advisory_xact_lock(4613, hashtext(%s))", [lock])
    doc = c.execute("select * from documents where id = %s for update", [document]).fetchone()
    findings, table = compare(c, doc, supplier, order)
    lines = (
        [x | {"sku": None} | {k: v for k, v in t.items() if k != "line"} for x, t in zip(doc["lines"], table, strict=True)]
        if table
        else doc["lines"]
    )
    total = (doc["fields"].get("total") or {}).get("value")
    auto = matching.who_can(findings) == "auto" and not doc["edited"]
    replaces = None
    if supplier and _key(doc):
        old = c.execute(
            "select id from documents where supplier_id = %s and number_key = %s and status = 'returned' and id <> %s order by id desc limit 1",
            [supplier["id"], _key(doc), document],
        ).fetchone()
        replaces = old and old["id"]
    before = doc["findings"]
    doc = c.execute(
        "update documents set status = %s, supplier_id = %s, supplier = %s, order_id = %s, order_data = %s, number_key = %s, total = %s, lines = %s, findings = %s, first_findings = coalesce(first_findings, %s),"
        " replaces = %s, version = version + 1, locked_until = null, tries = 0, decided_at = case when %s then now() end, problem = case when problem like 'unreadable%%' then problem end where id = %s returning *",
        [
            "approved" if auto else "needs_person",
            supplier and supplier["id"],
            _json(supplier) if supplier else None,
            order and order["id"],
            _json(order) if order else None,
            _key(doc),
            total,
            _json(lines),
            _json(findings),
            _json(findings),
            replaces,
            auto,
            document,
        ],
    ).fetchone()
    if auto or staff is None or before != findings:
        note(c, document, "approved" if auto else "compared", {"differences": [x["code"] for x in findings]})
    if auto:
        into_sheet(c, doc, "Mizan")
    return doc


def check(pool: ConnectionPool, doc: dict) -> None:
    supplier, order = (None, None) if doc["problem"] else facts(doc)
    with pool.connection() as c:
        settle(c, doc["id"], supplier, order)


def into_sheet(c: Conn, doc: dict, who: str) -> None:
    f = {k: v["value"] for k, v in doc["fields"].items()}
    accepted = ", ".join(sorted({texts.FINDING[x["code"]][1] for x in doc["findings"]}))
    at = c.execute("select to_char(now() at time zone %s, 'YYYY-MM-DD HH24:MI') t", [config.TZ]).fetchone()["t"]
    # The account to pay comes from our own records, never from the invoice.
    cells = [
        doc["id"],
        f["number"],
        doc["supplier"]["name_en"],
        f["order"],
        f["date"],
        f["net"],
        f["tax"],
        f["total"],
        doc["supplier"]["iban"],
        who,
        at,
        accepted,
    ]
    add_row(c, "Approved", str(doc["id"]), cells)


def add_row(c: Conn, tab: str, name: str, cells: list) -> None:
    c.execute("select pg_advisory_xact_lock(4614, hashtext(%s))", [tab])
    c.execute(
        "insert into sheet_rows (tab, key, row_no, cells) values (%s, %s, (select coalesce(max(row_no), 1) + 1 from sheet_rows where tab = %s), %s)"
        " on conflict (tab, key) do update set cells = excluded.cells, sent_at = null, run_at = now(), tries = 0",
        [tab, name, tab, _json(cells)],
    )


# ---- decisions by people ----
def _open(c: Conn, document: int, version: int | None = None) -> dict:
    doc = c.execute("select * from documents where id = %s for update", [document]).fetchone()
    if not doc:
        raise No("not_found")
    if doc["status"] != "needs_person":
        raise No("decided_already")
    if version is not None and doc["version"] != version:
        raise No("changed")
    return doc


def correct(
    pool: ConnectionPool, document: int, me: dict, version: int, name: str, line: int | None, marks: list[int], typed: str | None
) -> None:
    """A person clicks on the right place on the page, or types what it says. The code still reads the value."""
    with pool.connection() as c:
        doc = _open(c, document, version)
        by_id = {w.id: w for w in words_of(c, document)}
        if any(m not in by_id for m in marks):
            raise No("not_readable")
        text = typed.strip() if typed is not None else finder.say([by_id[m] for m in marks])
        value = parse(name, text)
        if value is None:
            raise No("not_readable")
        new = {"value": value, "words": marks if typed is None else [], "by": "person"}
        if name in ("quantity", "price", "amount", "item"):
            if line is None or not 0 <= line <= len(doc["lines"]) or line > 199:
                raise No("not_readable")
            if line == len(doc["lines"]):
                empty = {"value": None, "words": [], "by": "person"}
                doc["lines"].append({n: dict(empty) for n in ("item", "quantity", "price", "amount")} | {"sku": None})
            old, doc["lines"][line][name] = doc["lines"][line][name], new
        elif name in finder.FIELDS:
            old, doc["fields"][name] = doc["fields"].get(name) or {}, new
        else:
            raise No("not_readable")
        c.execute(
            "update documents set fields = %s, lines = %s, edited = true where id = %s",
            [_json(doc["fields"]), _json(doc["lines"]), document],
        )
        note(
            c,
            document,
            "corrected",
            {"field": name, "line": line, "before": old.get("value"), "after": value, "typed": typed is not None},
            me["id"],
        )
    again(pool, document, me)


def parse(name: str, text: str) -> str | None:
    if name in ("net", "tax", "total", "quantity", "price", "amount"):
        found = amounts(text)
        return str(found[0]) if found and abs(found[0]) < 10**10 else None
    if name == "date":
        d = a_date(text)
        return d and d.isoformat()
    if name == "iban":
        return iban(text)
    text = " ".join(text.split())
    if name == "tax_no":
        return text if finder.TAX_NO.fullmatch(plain(text)) else None
    if name == "order":
        return text.upper() if re.fullmatch(config.ORDER_PATTERN, text, re.I) else None
    return text[:200] or None if name == "item" else text if 0 < len(text) <= 40 else None


def link(pool: ConnectionPool, document: int, me: dict, version: int, line: int, sku: str) -> None:
    """ "This is our item." Remembered for the next invoice from this supplier."""
    with pool.connection() as c:
        doc = _open(c, document, version)
        if not doc["order_data"] or not 0 <= line < len(doc["lines"]) or sku not in {o["sku"] for o in doc["order_data"]["lines"]}:
            raise No("not_readable")
        doc["lines"][line]["linked"] = sku
        name = plain(doc["lines"][line]["item"]["value"] or "")
        if name and doc["supplier_id"]:
            c.execute(
                "insert into aliases values (%s, %s, %s, %s) on conflict (supplier_id, name) do update set sku = excluded.sku, staff_id = excluded.staff_id",
                [doc["supplier_id"], name, sku, me["id"]],
            )
        c.execute("update documents set lines = %s, edited = true where id = %s", [_json(doc["lines"]), document])
        note(c, document, "linked", {"line": line, "item": doc["lines"][line]["item"]["value"], "sku": sku}, me["id"])
    again(pool, document, me)


def again(pool: ConnectionPool, document: int, me: dict) -> None:
    with pool.connection() as c:
        doc = c.execute("select * from documents where id = %s", [document]).fetchone()
    supplier, order = facts(doc)
    with pool.connection() as c:
        _open(c, document)
        settle(c, document, supplier, order, me["id"])


def approve(pool: ConnectionPool, document: int, me: dict, version: int, reason: str, called: bool) -> None:
    """Checked once more at this moment: another invoice may have been approved since the page was opened."""
    with pool.connection() as c:
        doc = _open(c, document, version)
    supplier, order = facts(doc)
    with pool.connection() as c:
        seen = _open(c, document, version)["findings"]
        doc = settle(c, document, supplier, order, me["id"])
        if doc["findings"] != seen:
            changed = True  # saved, so that the page shows the new state
        else:
            changed = False
            need = matching.who_can(doc["findings"])
            codes = {x["code"] for x in doc["findings"]}
            if need == "nobody":
                raise No("not_yet")
            if need == "manager" and me["role"] != "manager":
                raise No("manager_only")
            if codes - {"over_auto_limit", "over_clerk_limit"} and len(reason) < 3:
                raise No("reason_needed")
            if "bank_changed" in codes and not called:
                raise No("call_needed")
            if "duplicate" in codes and next(x for x in doc["findings"] if x["code"] == "duplicate")["approved"]:
                raise No("paid_twice")
            c.execute(
                "update documents set status = 'approved', decided_by = %s, decided_at = now(), reason = %s, version = version + 1 where id = %s",
                [me["id"], reason or None, document],
            )
            note(c, document, "approved", {"reason": reason, "accepted": sorted(codes), "called_supplier": called or None}, me["id"])
            into_sheet(c, doc, me["login"])
    if changed:
        raise No("changed")


def ask_supplier(c: Conn, document: int, me: dict, version: int, subject: str, body: str) -> None:
    """To the address in our records, not to the sender: that one may be false."""
    doc = _open(c, document, version)
    if not doc["supplier"]:
        raise No("supplier_unknown")
    c.execute(
        "insert into mails (document_id, recipient, subject, body) values (%s, %s, %s, %s)",
        [document, doc["supplier"]["email"], subject, body],
    )
    _close(c, document, me, "returned", subject)


def close(c: Conn, document: int, me: dict, version: int, status: str, reason: str) -> None:
    _open(c, document, version)
    if status == "rejected" and len(reason) < 3:
        raise No("reason_needed")
    _close(c, document, me, status, reason)


def _close(c: Conn, document: int, me: dict, status: str, reason: str) -> None:
    c.execute(
        "update documents set status = %s, decided_by = %s, decided_at = now(), reason = %s, version = version + 1 where id = %s",
        [status, me["id"], reason or None, document],
    )
    note(c, document, status, {"reason": reason}, me["id"])


def reopen(c: Conn, document: int, me: dict) -> None:
    """For a mistake. Approved invoices stay approved: their payment may be on its way."""
    row = c.execute(
        "update documents set status = 'read', decided_by = null, decided_at = null, reason = null, kind = 'invoice', edited = true, run_at = now(), version = version + 1"
        " where id = %s and status in ('rejected', 'filed', 'returned') returning id",
        [document],
    ).fetchone()
    if not row:
        raise No("decided_already")
    note(c, document, "reopened", {}, me["id"])

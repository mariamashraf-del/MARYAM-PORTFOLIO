"""The weekly report: for the sheet and by email. Every figure is counted from the saved invoices."""

import os
from datetime import date, datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from . import config, texts
from .db import Conn
from .desk import add_row

HEAD = [
    "Week from",
    "Received",
    "Approved without a person",
    "Approved by a person",
    "Sent back",
    "Rejected",
    "Not invoices or the same file",
    "Still waiting",
    "Approved EGP",
    "Waiting EGP",
    "Billed above order or delivery EGP",
]


def week_of(day: date) -> date:
    """Weeks start on Sunday, the first working day in Egypt."""
    return day - timedelta(days=(day.weekday() + 1) % 7)


def today() -> date:
    return datetime.now(ZoneInfo(config.TZ)).date()


def figures(c: Conn, start: date) -> dict:
    zone = ZoneInfo(config.TZ)
    a, b = (datetime.combine(d, datetime.min.time(), zone) for d in (start, start + timedelta(days=7)))
    rows = c.execute(
        "select id, status, decided_by, total, lines, first_findings from documents where created_at >= %s and created_at < %s", [a, b]
    ).fetchall()
    kinds: dict[str, int] = {}
    above = Decimal(0)
    for r in rows:
        codes = {x["code"] for x in r["first_findings"] or []}
        for code in codes - {"over_auto_limit", "over_clerk_limit"}:
            kinds[code] = kinds.get(code, 0) + 1
        # A second copy isn't billed above the order, it is billed twice. It has its own count.
        if not codes & {"duplicate", "maybe_duplicate"}:
            above += _above(r["lines"], r["first_findings"] or [])

    def count(*states, auto=None):
        return sum(r["status"] in states and (auto is None or (r["decided_by"] is None) == auto) for r in rows)

    def money(*states):
        return sum((r["total"] or Decimal(0) for r in rows if r["status"] in states), Decimal(0))

    return {
        "week": start,
        "received": len(rows),
        "auto": count("approved", auto=True),
        "person": count("approved", auto=False),
        "returned": count("returned"),
        "rejected": count("rejected"),
        "filed": count("filed", "same_file"),
        "waiting": count("new", "read", "needs_person"),
        "approved_egp": money("approved"),
        "waiting_egp": money("new", "read", "needs_person"),
        "above_egp": above,
        "kinds": dict(sorted(kinds.items(), key=lambda k: -k[1])),
    }


def _above(lines: list[dict], findings: list[dict]) -> Decimal:
    """Before tax. If price and quantity of a line are both too high, the overlap is counted once:
    the surplus pieces at the invoice's price, and the price difference only on the others."""
    total = Decimal(0)
    for i in {x["line"] for x in findings if x["code"] in ("price_high", "quantity_high")}:
        price = next((x for x in findings if x["code"] == "price_high" and x["line"] == i), None)
        more = next((x for x in findings if x["code"] == "quantity_high" and x["line"] == i), None)
        if more:
            total += Decimal(more["difference"])
        if price and more:
            total += (Decimal(price["invoice"]) - Decimal(price["should"])) * Decimal(more["should"])
        elif price:
            total += Decimal(price["difference"])
    return total


def write(c: Conn, start: date, again: bool = False) -> bool:
    """Once a week. A second call for the same week only does something if a person asks."""
    c.execute("select pg_advisory_xact_lock(4615)")
    if not again and c.execute("select 1 from mails where week = %s", [start]).fetchone():
        return False
    f = figures(c, start)
    cells = [
        start.isoformat(),
        *(f[k] for k in ("received", "auto", "person", "returned", "rejected", "filed", "waiting")),
        *(str(f[k]) for k in ("approved_egp", "waiting_egp", "above_egp")),
    ]
    add_row(c, "Weekly", start.isoformat(), cells)
    c.execute(
        "insert into mails (week, recipient, subject, body) values (%s, %s, %s, %s)",
        [start, os.environ["REPORT_TO"], f"فواتير الأسبوع من {start}", body(f)],
    )
    return True


def body(f: dict) -> str:
    found = "\n".join(f"- {texts.FINDING[k][0]}: {n}" for k, n in f["kinds"].items()) or "- مفيش"
    return f"""فواتير الأسبوع من {f["week"]} لغاية {f["week"] + timedelta(days=6)}

وصل: {f["received"]}
اتوافق عليها من غير تدخل: {f["auto"]}
وافق عليها حد من الفريق: {f["person"]}
رجعت للمورد للتصحيح: {f["returned"]}
اترفضت: {f["rejected"]}
مش فواتير أو نفس الملف: {f["filed"]}
لسه مستنية: {f["waiting"]} بقيمة {texts.egp(f["waiting_egp"])} جنيه

إجمالي الموافق عليه: {texts.egp(f["approved_egp"])} جنيه
مبالغ في الفواتير أعلى من أمر الشراء أو من اللي وصل، قبل الضريبة: {texts.egp(f["above_egp"])} جنيه

الاختلافات اللي لقاها ميزان:
{found}
"""


def due(now: datetime) -> date | None:
    """Sunday from eight in the morning: the week that just ended. Later in the week too, if Mizan was off."""
    start = week_of(now.date())
    return start - timedelta(days=7) if now.date() > start or now.hour >= 8 else None

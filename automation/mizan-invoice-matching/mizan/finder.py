"""Finds the fields of an invoice among the words on its pages, by rules.

Every value keeps the numbers of the words it was read from. What the rules can't find is left open.
"""

import re
from dataclasses import dataclass, field
from decimal import Decimal

from . import config
from .reader import DOUBT
from .values import MONTHS, a_date, amounts, cents, iban, plain

FIELDS = ("number", "date", "order", "tax_no", "iban", "net", "tax", "total")
TAX_NO = re.compile(r"\d{3}-\d{3}-\d{3}")

NUMBER = re.compile(r"(invoice|inv|bill)\.? ?(no|number|num|nr|#)\b|رقم (ال)?فاتوره|فاتوره (ضريبيه )?رقم")
DATE = re.compile(r"(?<!due )\b(date|dated|issued)\b|تاريخ|تحريرا")
NET = re.compile(r"sub ?-?total|total before|before (tax|vat)|net (amount|total)|total net|excl|قبل الضريبه|المجموع|الصافي")
TAX = re.compile(r"\bvat\b|value added|sales tax|\btax \(?\d|القيمه المضافه|ض\.?ق\.?م|\bضريبه\b.*\d")
TOTAL = re.compile(
    r"total due|grand total|amount (due|payable)|total (amount|payable|to pay)|balance due|to pay|^total\b|المستحق|النهائي|المطلوب سداده|شامل الضريبه|اجمالي الفاتوره|^الاجمالي"
)
COLUMNS = {
    "quantity": re.compile(r"^(qty|quantity|units|count|pcs|كميه|الكميه|العدد|عدد)"),
    "price": re.compile(r"price|\brate\b|unit cost|سعر|الفئه|فئه"),
    "amount": re.compile(r"amount|value|^total|line total|القيمه|قيمه|الاجمالي|اجمالي|المبلغ"),
    "item": re.compile(r"description|^item|product|details|الصنف|البيان|الوصف"),
}
NOT_INVOICE = re.compile(
    r"statement of account|account statement|not an invoice|delivery note|quotation|pro-?forma|كشف حساب|عرض سعر|اذن تسليم"
)


@dataclass
class Word:
    id: int
    page: int
    text: str
    x0: float
    y0: float
    x1: float
    y1: float
    plain: str = ""
    digits: tuple[str, ...] = ()  # other readings of a doubtful scan
    sure: int = 100

    @property
    def middle(self) -> float:
        return (self.y0 + self.y1) / 2


@dataclass
class Found:
    """A value and the words it came from. by: rules, ai or person."""

    value: str | None = None
    words: list[int] = field(default_factory=list)
    by: str = "rules"

    def json(self) -> dict:
        return {"value": self.value, "words": self.words, "by": self.by}


def number_words(pages: list[dict]) -> list[Word]:
    out = []
    for p, page in enumerate(pages):
        for w in page["words"]:
            out.append(Word(len(out), p, w["t"], *w["box"], plain(w["t"]), tuple(w.get("digits", ())), w.get("sure", 100)))
    return out


def rows_of(words: list[Word]) -> list[list[Word]]:
    """Words that stand side by side, page by page, from top to bottom. Allows for a page scanned a little crooked."""
    out = []
    for p in sorted({w.page for w in words}):
        rows: list[list[Word]] = []
        for w in sorted((w for w in words if w.page == p), key=lambda w: w.x0):
            best = min(rows, key=lambda r: abs(r[-1].middle - w.middle), default=None)
            if best and abs(best[-1].middle - w.middle) < 0.45 * min(w.y1 - w.y0, best[-1].y1 - best[-1].y0) + 0.0015:
                best.append(w)
            else:
                rows.append([w])
        out += sorted(rows, key=lambda r: sum(w.middle for w in r) / len(r))
    return out


def phrases(row: list[Word]) -> list[list[Word]]:
    """Splits a row at wide gaps, such as between the columns of a table."""
    out = [[row[0]]]
    for w in row[1:]:
        if w.x0 - out[-1][-1].x1 > 0.85 * (w.y1 - w.y0):
            out.append([w])
        else:
            out[-1].append(w)
    return out


def say(words: list[Word]) -> str:
    """Words in reading order: from the right if they are Arabic."""
    runs: list[tuple[bool, list[str]]] = []
    for w in words:
        arabic = bool(re.search(r"[\u0621-\u064a]", w.text))
        if runs and runs[-1][0] == arabic:
            runs[-1][1].append(w.text)
        else:
            runs.append((arabic, [w.text]))
    mostly = sum(len(r[1]) for r in runs if r[0]) * 2 > sum(len(r[1]) for r in runs if r[0] or re.search("[A-Za-z]", "".join(r[1])))
    parts = [" ".join(reversed(ws) if arabic else ws) for arabic, ws in runs]
    return " ".join(reversed(parts) if mostly else parts)


def gap(a: list[Word], b: list[Word]) -> float:
    return max(0.0, min(w.x0 for w in a) - max(w.x1 for w in b), min(w.x0 for w in b) - max(w.x1 for w in a))


def labelled(rows, pattern, fits, below=True, last=False) -> list[Word] | None:
    """The fitting words closest to a label: in the same row, or right under it."""
    hits = []
    for i, row in enumerate(rows):
        groups = phrases(row)
        for g in groups:
            # A label can be one phrase, or its value can follow in the same phrase.
            if not pattern.search(plain(say(g))) and not pattern.search(plain(" ".join(w.text for w in g))):
                continue
            label = [w for w in g if not fits([w])] or g
            options = (
                [[w] for w in row]
                + [list(t) for t in zip(row, row[1:], strict=False)]
                + [list(t) for t in zip(row, row[1:], row[2:], strict=False)]
            )
            near = sorted((o for o in options if fits(o)), key=lambda o: (round(gap(label, o), 3), -len(o)))
            if near:
                hits.append(near[0])
            elif below and i + 1 < len(rows) and rows[i + 1][0].page == row[0].page:
                under = [p for p in phrases(rows[i + 1]) if gap(label, p) == 0 and min(w.y0 for w in p) - g[0].y1 < 2 * (g[0].y1 - g[0].y0)]
                hits += [o for p in under for o in ([w] for w in p) if fits(o)][:1] or [p for p in under if fits(p)][:1]
    return (hits[-1] if last else hits[0]) if hits else None


def _is_money(ws: list[Word]) -> bool:
    return len(ws) == 1 and bool(re.search(r"[.,٫]\d{2}$", ws[0].plain.strip(" :"))) and bool(amounts(ws[0].text))


def is_number(ws: list[Word]) -> bool:
    t = [w.text.strip(":,.()") for w in ws]
    if len(ws) > 2 or _is_date(ws) or any(TAX_NO.fullmatch(w.plain) or iban(w.text) or a_date(w.text) for w in ws):
        return False
    if len(ws) == 2:  # "DR 2231"
        return (
            ws[1].x0 - ws[0].x1 < ws[0].y1 - ws[0].y0
            and bool(re.fullmatch(r"[A-Z]{1,5}", t[0]))
            and bool(re.fullmatch(r"\d+", ws[1].plain.strip(":,.()")))
        )
    if re.search(r"[0-9]", t[0]) and re.search(r"[\u0660-\u0669]", t[0]):  # two kinds of figures in one number: misread
        return False
    return bool(re.fullmatch(r"[\w/.\-]{1,25}", t[0])) and bool(re.search(r"\d", ws[0].plain)) and not _is_money(ws)


def _is_date(ws: list[Word]) -> bool:
    return len(ws) in (1, 3) and a_date(" ".join(w.text for w in ws)) is not None


def _all_dates(rows) -> list[list[Word]]:
    out = []
    for row in rows:
        out += [[w] for w in row if _is_date([w])]
        out += [
            list(t) for t in zip(row, row[1:], row[2:], strict=False) if any(w.plain.strip(".,") in MONTHS for w in t) and _is_date(list(t))
        ]
    return out


def _tax_no(w: Word) -> str | None:
    if not (m := TAX_NO.search(w.plain)):
        return None
    # Groups of Arabic digits with a dash between them stand from right to left.
    return "-".join(reversed(m[0].split("-"))) if re.search(r"[\u0660-\u0669]", w.text) else m[0]


def _ibans(rows) -> list[tuple[str, list[Word]]]:
    out = []
    for row in rows:
        for i, w in enumerate(row):
            if re.match(r"[A-Z]{2}\d{2}", w.text):
                for n in range(1, 9):
                    if (v := iban("".join(x.text for x in row[i : i + n]))) and i + n <= len(row):
                        out.append((v, row[i : i + n]))
                        break
    return out


def _header(rows, i) -> dict[str, list[Word]] | None:
    """The columns, if a table starts at row i. Its titles may stand in two lines."""
    if sum(bool(re.search(r"\d", w.text)) for w in rows[i]) > 1:
        return None
    columns = {}
    for g in phrases(rows[i]):
        under = [w for w in rows[i + 1] if gap([w], g) == 0 and w.page == g[0].page] if i + 1 < len(rows) else []
        text = plain(say(g))
        for name in ("quantity", "price", "amount", "item"):
            if name not in columns and COLUMNS[name].search(text):
                columns[name] = g + [w for w in under if not re.search(r"\d", w.text) and name != "item" and COLUMNS[name].search(w.plain)]
                break
    return columns if {"quantity", "price", "amount"} <= columns.keys() else None


def _numbers(row, column, others) -> list[Word]:
    """Numbers of a row that can belong to a column, closest first."""
    fits = [w for w in row if amounts(w.text) or w.digits]
    return sorted(
        (w for w in fits if gap([w], column) <= min((gap([w], o) for o in others), default=1) + 0.03), key=lambda w: gap([w], column)
    )


def _lines(rows) -> tuple[list[dict], set[int]]:
    lines, used, columns, near = [], set(), None, 0.0
    for i, row in enumerate(rows):
        if header := _header(rows, i):
            columns = header
            used |= {w.id for g in header.values() for w in g}
            continue
        if not columns or all(w.id in used for w in row):
            continue
        text = plain(say(row))
        numbers = {n: _numbers(row, columns[n], [columns[o] for o in columns if o != n]) for n in ("quantity", "price", "amount")}
        if (
            lines
            and (NET.search(text) or TAX.search(text) or TOTAL.search(text))
            and not (numbers["quantity"] and numbers["price"] and numbers["amount"])
        ):
            break
        best = None
        for q in numbers["quantity"][:3]:
            for p in numbers["price"][:3]:
                for a in numbers["amount"][:3]:
                    if len({q.id, p.id, a.id}) == 3 and (v := multiply(readings(q), readings(p), readings(a))):
                        best = best or (q, p, a, v)
        if not best and all(numbers.values()):
            q, p, a = (numbers[n][0] for n in ("quantity", "price", "amount"))
            if len({q.id, p.id, a.id}) == 3 and all(amounts(w.text) and w.sure >= DOUBT for w in (q, p, a)):
                best = (q, p, a, tuple(amounts(w.text)[0] for w in (q, p, a)))
        sure = {n: w for n, ws in numbers.items() for w in ws[:1] if amounts(w.text) and w.sure >= DOUBT}
        if not best and len(sure) >= 2 and "amount" in sure and len({w.id for w in sure.values()}) == len(sure):
            # One figure can't be read. The line is kept with a gap, so that a person sees what is missing.
            lines.append(
                {"item": Found()} | {n: Found(str(amounts(sure[n].text)[0]), [sure[n].id]) if n in sure else Found() for n in numbers}
            )
            name = [w for w in row if w.id not in {w.id for w in sure.values()}]
            lines[-1]["item"] = Found(say(name), [w.id for w in name]) if name else Found()
            used |= {w.id for w in row}
            near = max(w.y1 for w in row)
            continue
        if best:
            q, p, a, (vq, vp, va) = best
            name = [w for w in row if w.id not in (q.id, p.id, a.id)]
            lines.append(
                {
                    "item": Found(say(name), [w.id for w in name]),
                    "quantity": Found(str(vq), [q.id]),
                    "price": Found(str(vp), [p.id]),
                    "amount": Found(str(va), [a.id]),
                }
            )
            used |= {w.id for w in row}
            near = max(w.y1 for w in row)
        elif lines and row[0].page == rows[i - 1][0].page and min(w.y0 for w in row) - near < 0.8 * (row[0].y1 - row[0].y0):
            # A second line of the description, or its translation.
            lines[-1]["item"].value += " " + say(row)
            lines[-1]["item"].words += [w.id for w in row]
            used |= {w.id for w in row}
            near = max(w.y1 for w in row)
    return lines, used


def readings(w: Word) -> list[Decimal]:
    """What a word can mean, likeliest first."""
    return list(dict.fromkeys(amounts(w.text) + [a for d in w.digits for a in amounts(d)]))


def multiply(qs: list[Decimal], ps: list[Decimal], totals: list[Decimal]) -> tuple[Decimal, Decimal, Decimal] | None:
    """The reading of three numbers in which quantity times price is the amount."""
    for q in qs:
        for p in ps:
            for a in totals:
                if q > 0 and abs(cents(q * p) - a) <= Decimal("0.01"):
                    return q, p, a
    return None


def prove(got: dict[str, Found], lines: list[dict], words: list[Word]) -> None:
    """Sums as evidence. If a label is missing or a scan is doubtful, the three figures are looked for that fit together:
    the sum of the lines, its tax, and both added up. What was read for certain next to its label stays as it is,
    so a wrong sum on the invoice isn't hidden."""
    by_id = {w.id: w for w in words}

    def certain(f: Found) -> bool:
        return f.value is not None and all(by_id[i].sure >= DOUBT for i in f.words)

    if all(certain(got[n]) for n in ("net", "tax", "total")) or not lines or any(x["amount"].value is None for x in lines):
        return
    net = sum(Decimal(x["amount"].value) for x in lines)
    figures = [(w, v) for w in words for v in readings(w) if re.search(r"[.,٫]\d\d$", w.plain.strip(" :")) or w.digits]
    for w, v in figures:
        if abs(v - cents(net * config.TAX_RATE)) <= Decimal("0.05"):
            trio = {"net": net, "tax": v, "total": net + v}
            places = {n: next((x for x, y in figures if y == value and (n != "tax" or x is w)), None) for n, value in trio.items()}
            if all(places.values()) and all(not certain(got[n]) or Decimal(got[n].value) == trio[n] for n in trio):
                for n in trio:
                    got[n] = Found(str(cents(trio[n])), [places[n].id])
                return
    for n in ("net", "tax", "total"):
        if got[n].value is not None and not certain(got[n]):
            got[n] = Found()


def find(words: list[Word], own_tax_no: str, order_pattern: str) -> dict:
    """{"kind", "fields": {name: Found}, "lines": [...]}"""
    rows = rows_of(words)
    got = {f: Found() for f in FIELDS}
    everything = plain(" ".join(say(r) for r in rows[:40]))
    lines, in_table = _lines(rows)
    rest = [r for r in ([w for w in row if w.id not in in_table] for row in rows) if r]

    def put(name, ws, value):
        if ws and (
            name in ("net", "tax", "total", "iban") or all(w.sure >= DOUBT for w in ws)
        ):  # sums and check digits have their own proof
            got[name] = Found(value, [w.id for w in ws])

    orders = [w for w in words if re.fullmatch(order_pattern, w.text.strip(".,:()"), re.I)]
    if len({w.text.strip(".,:()").upper() for w in orders}) == 1:
        put("order", orders[:1], orders[0].text.strip(".,:()").upper())
    taxes = [w for w in words if (no := _tax_no(w)) and no != own_tax_no]
    if len({_tax_no(w) for w in taxes}) == 1:
        put("tax_no", taxes[:1], _tax_no(taxes[0]))
    accounts = _ibans(rows)
    if len({a[0] for a in accounts}) == 1:
        put("iban", accounts[0][1], accounts[0][0])
    used = {w for f in got.values() for w in f.words}
    if ws := labelled(rest, NUMBER, lambda ws: not {w.id for w in ws} & used and is_number(ws)):
        put("number", ws, " ".join(w.text.strip(":,.()") for w in ws))
    dates = _all_dates(rest)
    ws = labelled(rest, DATE, _is_date) or (dates[0] if len({a_date(" ".join(w.text for w in d)) for d in dates}) == 1 else None)
    put("date", ws, ws and a_date(" ".join(w.text for w in ws)).isoformat())

    for name, pattern, never in (("net", NET, None), ("tax", TAX, NET), ("total", TOTAL, NET)):
        for row in [*reversed(rest)]:
            text = plain(say(row))
            money = [w for w in row if _is_money([w])]
            if money and pattern.search(text) and not (never and never.search(text)):
                labels = [x for x in row if not _is_money([x])] or row
                w = min(money, key=lambda w: gap([w], labels)) if name == "total" else money[-1]
                put(name, [w], str(amounts(w.text)[0]))
                break
        if got[name].value is None:
            others = [r for r in rest if not (never and never.search(plain(say(r))))]
            if ws := labelled(others, pattern, _is_money):
                put(name, ws, str(amounts(ws[0].text)[0]))
    prove(got, lines, [w for r in rest for w in r])
    kind = "other" if NOT_INVOICE.search(everything) else "invoice"
    return {"kind": kind, "fields": got, "lines": lines}


def missing(found: dict) -> list[str]:
    return [f for f in ("number", "date", "net", "tax", "total") if found["fields"][f].value is None] + (
        [] if found["lines"] else ["lines"]
    )

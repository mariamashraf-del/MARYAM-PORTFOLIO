"""Reads amounts, dates and account numbers out of text. Only exact decimals, never floats."""

import re
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from .reader import DIGITS

CENT = Decimal("0.01")
MONTHS = {
    m: i % 12 + 1
    for i, m in enumerate(
        ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]
        + ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
        + ["يناير", "فبراير", "مارس", "ابريل", "مايو", "يونيو", "يوليو", "اغسطس", "سبتمبر", "اكتوبر", "نوفمبر", "ديسمبر"]
    )
}


def cents(n: Decimal) -> Decimal:
    return n.quantize(CENT, ROUND_HALF_UP)


def plain(text: str) -> str:
    """For comparing words: one spelling for letters that people mix up, no vowel marks, Western digits."""
    text = re.sub(r"[\u064b-\u0652\u0640\u200e\u200f\u2066-\u2069]", "", text.lower()).translate(DIGITS)
    return re.sub("[أإآ]", "ا", text).replace("ى", "ي").replace("ة", "ه")


def amounts(text: str) -> list[Decimal]:
    """What a number can mean, likeliest first. "1.250" may be a thousand and more, or one and a quarter."""
    t = text.translate(DIGITS).replace("٬", ",").replace("٫", ".").replace("'", ",").strip(" :;()|")
    t = re.sub(r"^(egp|e£|le|جنيه|ج\.م)\.?|(egp|le|جنيه|ج\.م)\.?$", "", t, flags=re.I).strip()
    if not re.fullmatch(r"-?\d[\d.,]*", t) or t[-1] in ".,":
        return []
    last = max(t.rfind("."), t.rfind(","))
    if last < 0:
        return [Decimal(t)] if len(t) <= 12 else []
    mark, behind = t[last], len(t) - last - 1
    other = "," if mark == "." else "."
    groups = re.fullmatch(rf"-?\d{{1,3}}(?:{re.escape(mark)}\d{{3}})+", t) is not None
    as_thousands = Decimal(t.replace(mark, "")) if groups else None
    head = t[:last].replace(other, "")
    if mark in head or len(t) > 18 or not re.fullmatch(rf"-?\d{{1,3}}(?:{re.escape(other)}\d{{3}})*|-?\d+", t[:last]):
        return [as_thousands] if groups else []
    as_decimal = Decimal(head + "." + t[last + 1 :])
    if not groups or other in t:
        return [as_decimal]
    return [as_thousands, as_decimal] if behind == 3 else [as_decimal]


def a_date(text: str) -> date | None:
    """Day first, as in Egypt. Nothing is guessed for a year of two digits."""
    t = plain(text).strip(" .,:;")
    try:
        if m := re.fullmatch(r"(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})", t):
            return date(*map(int, m.groups()))
        if m := re.fullmatch(r"(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})", t):
            return date(int(m[3]), int(m[2]), int(m[1]))
        if (m := re.fullmatch(r"(\d{1,2})(?:st|nd|rd|th)?[ -]([^\W\d]+)\.?,?[ -](\d{4})", t)) and m[2] in MONTHS:
            return date(int(m[3]), MONTHS[m[2]], int(m[1]))
        if (m := re.fullmatch(r"([^\W\d]+)\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})", t)) and m[1] in MONTHS:
            return date(int(m[3]), MONTHS[m[1]], int(m[2]))
    except ValueError:
        pass
    return None


def iban(text: str) -> str | None:
    """Only a number whose check digits are right."""
    t = re.sub(r"[\s-]", "", text.translate(DIGITS)).upper()
    if not re.fullmatch(r"[A-Z]{2}\d{2}[A-Z0-9]{11,30}", t) or (t.startswith("EG") and len(t) != 29):
        return None
    return t if int("".join(str(int(ch, 36)) for ch in t[4:] + t[:4])) % 97 == 1 else None


def key(number: str) -> str:
    """ "DR-2231", "dr 2231" and "DR/2231" are the same invoice number. Scans mix up O and 0, and I, l and 1,
    so two numbers that differ only in these count as the same."""
    return re.sub(r"[\W_]", "", plain(number)).translate(str.maketrans("oil", "011"))

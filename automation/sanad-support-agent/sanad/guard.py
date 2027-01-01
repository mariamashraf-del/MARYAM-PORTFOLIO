"""Reads every answer before the customer does. It can only refuse, never rewrite.

An answer is refused if it contains a number, link, phone or email that no source gave, if it claims something
was done that wasn't, or if it is not in a language the customer can read.
"""

import re
from dataclasses import dataclass, field
from datetime import date

from .knowledge import fold

NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
_N = r"(\d+(?:[.,]\d+)*)\s*(?:-\s*)?(?:working )?"
AMOUNTS = [
    re.compile(_N + r"(?:يوم|ايام|شهر|شهور|اشهر|سنه|سنين|سنوات|ساعه|ساعات|days?|months?|years?|hours?)"),
    re.compile(_N + r"(?:جنيه|egp|pounds?)"),
    re.compile(_N + r"(?:%|٪|في الميه|percent)"),
]
CONTACT = re.compile(
    r"(?:https?://|www\.)\S+|[\w.+-]+@[\w-]+\.[\w.]+|\b[\w-]+\.(?:com|net|org|co|io|ru|info|shop|site|link|example)\b(?:/\S*)?", re.I
)
CITE = re.compile(r"\s*[\[(]\s*S(\d+)(?:\s*[,،]\s*S?(\d+))*\s*[\])]")
OTHER_SCRIPT = re.compile(r"[\u0400-\u04ff\u0900-\u0dff\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]")
DONE = {
    "refund_item": r"(?:تم|اتم|خلصنا) (?:رد|ارجاع|استرجاع|استرداد|تحويل)|(?:رجعنا|رديت|رجعت|حولنا)(?:لك| لك| المبلغ| الفلوس)|الفلوس (?:رجعت|اترجعت|اتحولت)|(?:has|have) been refunded|(?:i|we)(?:'ve| have)? refunded|refund (?:is|was|has been) (?:done|complete|processed|issued|sent)",
    "cancel_order": r"(?:تم|اتم) الغاء|(?:الغيت|لغيت|لغينا|الغينا)(?:لك| لك| الطلب| الاوردر)|الطلب اتلغي|(?:has|have) been cancell?ed|(?:i|we)(?:'ve| have)? cancell?ed",
    "change_address": r"(?:تم|اتم) (?:تغيير|تعديل|تحديث)|(?:غيرت|غيرنا|عدلت|عدلنا)(?:لك| لك| العنوان)|address (?:has been|was|is now) (?:changed|updated)|(?:i|we)(?:'ve| have)? (?:changed|updated) (?:the|your) address",
}
SECRET = r"(?:رقم|بيانات|كود)[^.؟\n]{0,15}(?:الكارت|الفيزا|البطاقه|cvv)|كلمه (?:السر|المرور)|card (?:number|details)|cvv|password|pin code"

WEEKDAYS = (
    "الاثنين|الاتنين|monday",
    "الثلاثاء|التلات|tuesday",
    "الاربعاء|الاربع|wednesday",
    "الخميس|thursday",
    "الجمعه|friday",
    "السبت|saturday",
    "الاحد|الحد|sunday",
)
# Fire can't wait for a model, and mustn't depend on one.
DANGER = r"شرار|شراره|ريحه (?:حريق|شياط)|بيتحرق|بتتحرق|بتولع|دخان|كهربتني|كهربني|اتكهربت|burning|sparks?\b|smok(?:e|ing)|electric shock|electrocuted|on fire"
COMPLAINT = r"\b(?:ا|ن|ه)شتكي\b|\bشكوي\b|\bcomplaint\b|\bcomplain\b"
STATUS = {
    "preparing": r"بيتجهز|بيجهز|قيد التجهيز|preparing|being prepared",
    "shipped": r"اتشحن|في الطريق|مع شركه الشحن|خرج للتوصيل|shipped|on its way|with the courier",
    "delivered": r"اتسلم|تم التسليم|تم توصيل|delivered",
    "cancelled": r"ملغي|اتلغي|cancell?ed",
}
NOT = r"(?:\bمش |\bما ?|\bلسه ما|\bnot |n't |\bbefore |\buntil |\bonce |\bif |\bلو |\bبعد ما |\bقبل ما )[^.\n]{0,12}$"
PROMISE = r"\b(?:i'll|i will|let me|let's) (?:\w+ )?(?:search|check|look|find|fetch)|\b(?:هبحث|هدور|هشوف|هراجع|ساقوم|سابحث|ساتحقق|خليني اشوف|خليني ابحث|دعني ابحث|دعني اتحقق)\b"


@dataclass
class Check:
    text: str
    problems: list[str] = field(default_factory=list)
    cited: list[int] = field(default_factory=list)


def _is_card(digits: str) -> bool:
    total = sum(d if i % 2 == 0 else (d * 2 - 9 if d > 4 else d * 2) for i, d in enumerate(map(int, reversed(digits))))
    return 13 <= len(digits) <= 19 and total % 10 == 0


def hide_cards(text: str) -> str:
    """Card numbers are taken out before a message is saved, so neither the model nor the help desk ever gets one."""
    return re.sub(r"\b\d(?:[ -]?\d){12,18}\b", lambda m: "****" if _is_card(re.sub(r"\D", "", m[0])) else m[0], text)


def needs_person(text: str) -> str:
    return "danger" if re.search(DANGER, fold(text)) else "complaint" if re.search(COMPLAINT, fold(text)) else ""


def wrong_status(text: str, orders: dict[str, str]) -> str:
    """Looks at sentences about one order that name another status than it has."""
    for sentence in re.split(r"[.\n؟?!](?!\d)", fold(text)):
        named = [o for o in orders if re.search(rf"\b{o}\b", sentence)]
        if len(named) != 1:
            continue
        true = orders[named[0]]
        said = [s for s, words in STATUS.items() if (m := re.search(words, sentence)) and not re.search(NOT, sentence[: m.start()])]
        if said and true not in said:
            return f"Order {named[0]} is {true}, not {said[0]}."
    return ""


def _plain(n: str) -> str:
    """1,250.00 and 1250 are the same number."""
    n = re.sub(r"[.,](?=\d{3}(?:\D|$))", "", n).replace(",", ".")
    return (n.rstrip("0").rstrip(".") if "." in n else n).lstrip("0") or "0"


def numbers(text: str) -> set[str]:
    return {_plain(n) for n in NUMBER.findall(fold(text))} | {part for n in NUMBER.findall(fold(text)) for part in re.split(r"[.,]", n)}


def check(
    answer: str, said: str, facts: str, sections: dict[int, str], done: set[str], language: str = "", orders: dict[str, str] | None = None
) -> Check:
    """said: what the customer wrote. facts: what tools returned or the team said. done: actions that really happened."""
    known = f"{said} {facts}"
    cited = [int(n) for m in CITE.finditer(answer) for n in re.findall(r"\d+", m[0])]
    text = re.sub(r"[ \t]{2,}", " ", CITE.sub("", answer)).strip()
    out = Check(text, cited=[i for i in dict.fromkeys(cited) if i in sections])
    if not text:
        out.problems.append("The answer is empty.")
        return out
    if len(text) > 1500:
        out.problems.append("The answer is too long. Use at most five sentences.")
    if OTHER_SCRIPT.search(text):
        out.problems.append("The answer contains another language than Arabic or English.")
    if re.search(
        r"</?\w+>|[{}]|\bS\d+\b|(?:search_help|get_order|list_orders|hand_to_person|refund_item|cancel_order|change_address)", text
    ):
        out.problems.append("The answer contains technical text. Write plain sentences for the customer.")
    arabic = len(re.findall(r"[\u0621-\u064a]", text)) / max(len(re.findall(r"[^\W\d_]", text)), 1)
    if (language == "ar" and arabic < 0.5) or (language == "en" and arabic > 0.3):
        out.problems.append(f"The answer is in the wrong language. Write {'Egyptian Arabic' if language == 'ar' else 'English'}.")
    if re.search(
        r"(?:اضغط|دوس|اضغطي|دوسي|\bزر\b|الزر|زرار|(?:تلغيه|ترجعه|تغيره) من هنا)|(?:press|click|tap) (?:on )?(?:the|this) ", fold(text)
    ):
        out.problems.append("The customer sees no button now. Call the tool for the action, then a button appears.")
    if wrong := wrong_status(text, orders or {}):
        out.problems.append(wrong)
    if re.search(PROMISE, fold(text)):
        out.problems.append("You said that you will look something up. Don't announce it: call the tool now, or answer.")
    body = re.sub(r"^\s*\d+[.)-]\s", "", fold(text), flags=re.M)  # the numbers of a list
    allowed = numbers(known)
    if strange := [n for n in dict.fromkeys(NUMBER.findall(body)) if _plain(n) not in allowed]:
        out.problems.append(f"These numbers are in no source: {', '.join(strange[:5])}.")
    # "Is it 90 days?" must not turn into "yes, 90 days". Such a number may be repeated only beside one the shop gave.
    given = numbers(facts)
    for unit in AMOUNTS:
        said_here = unit.findall(body)
        echoed = [n for n in dict.fromkeys(said_here) if _plain(n) in allowed and _plain(n) not in given]
        if echoed and len(echoed) == len(set(said_here)):
            out.problems.append(
                f"Only the customer said this, no source confirms it: {', '.join(echoed[:5])}. Give the number from the help pages."
            )
    # Models are bad at working out weekdays. One is allowed if a date in the sources falls on it, or a source or the customer names it.
    falls_on = {date(*map(int, d)).weekday() for d in re.findall(r"\b(20\d\d)-(0[1-9]|1[0-2])-([0-2]\d)\b", facts)}
    for n, names in enumerate(WEEKDAYS):
        pattern = rf"(?:\bيوم (?:{names})\b|\b(?:{names.split('|')[-1]})\b)"
        if n not in falls_on and re.search(pattern, body) and not re.search(names, fold(known)):
            out.problems.append("The weekday is wrong. Give the date instead.")
    low = fold(facts)
    if links := [m for m in dict.fromkeys(CONTACT.findall(text)) if fold(m).rstrip(".,؛،)") not in low]:
        out.problems.append(f"These links or addresses are in no source: {', '.join(links[:3])}.")
    for tool, words in DONE.items():
        if tool not in done and re.search(words, fold(text)):
            out.problems.append(f"The answer says that something was done ({tool}), but it was not.")
    if (m := re.search(SECRET, fold(text))) and not re.search(
        r"(?:مش|ما|لا|عمرنا|بلاش|never|not|don't|won't)\b[^.\n]{0,40}$", fold(text)[: m.start()]
    ):
        out.problems.append("The answer asks for card details or a password. Never do that.")
    return out

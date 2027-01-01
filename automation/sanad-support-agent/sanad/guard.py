"""Reads every answer before the customer does. It can only refuse, never rewrite.

An answer is refused if it contains a number, link, phone or email that no source gave, if it claims something
was done that wasn't, or if it is not in a language the customer can read.
"""

import re
from dataclasses import dataclass, field

from .knowledge import fold

NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
AMOUNT = re.compile(
    r"(\d+(?:[.,]\d+)*)\s*(?:-\s*)?(?:يوم|ايام|جنيه|شهر|شهور|اشهر|سنه|سنين|سنوات|ساعه|ساعات|%|٪|في الميه|days?|months?|years?|hours?|egp|pounds?|percent)"
)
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

# Fire can't wait for a model, and mustn't depend on one.
DANGER = r"شرار|شراره|ريحه (?:حريق|شياط)|بيتحرق|بتتحرق|بتولع|دخان|كهربتني|كهربني|اتكهربت|burning|sparks?\b|smok(?:e|ing)|electric shock|electrocuted|on fire"
PROMISE = r"\b(?:i'll|i will|let me|let's) (?:\w+ )?(?:search|check|look|find|fetch)|\b(?:هبحث|هدور|هشوف|هراجع|ساقوم|سابحث|ساتحقق|خليني اشوف|خليني ابحث|دعني ابحث|دعني اتحقق)\b"


@dataclass
class Check:
    text: str
    problems: list[str] = field(default_factory=list)
    cited: list[int] = field(default_factory=list)


def danger(text: str) -> bool:
    return re.search(DANGER, fold(text)) is not None


def _plain(n: str) -> str:
    """1,250.00 and 1250 are the same number."""
    n = re.sub(r"[.,](?=\d{3}(?:\D|$))", "", n).replace(",", ".")
    return (n.rstrip("0").rstrip(".") if "." in n else n).lstrip("0") or "0"


def numbers(text: str) -> set[str]:
    return {_plain(n) for n in NUMBER.findall(fold(text))} | {part for n in NUMBER.findall(fold(text)) for part in re.split(r"[.,]", n)}


def check(answer: str, said: str, facts: str, sections: dict[int, str], done: set[str], language: str = "") -> Check:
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
    if re.search(r"</?\w+>|[{}]|\bS\d+\b|search_help|get_order|list_orders|hand_to_person", text):
        out.problems.append("The answer contains technical text. Write plain sentences for the customer.")
    arabic = len(re.findall(r"[\u0621-\u064a]", text)) / max(len(re.findall(r"[^\W\d_]", text)), 1)
    if (language == "ar" and arabic < 0.5) or (language == "en" and arabic > 0.3):
        out.problems.append(f"The answer is in the wrong language. Write {'Egyptian Arabic' if language == 'ar' else 'English'}.")
    if re.search(PROMISE, fold(text)):
        out.problems.append("You said that you will look something up. Don't announce it: call the tool now, or answer.")
    body = re.sub(r"^\s*\d+[.)-]\s", "", fold(text), flags=re.M)  # the numbers of a list
    allowed = numbers(known)
    if strange := [n for n in dict.fromkeys(NUMBER.findall(body)) if _plain(n) not in allowed]:
        out.problems.append(f"These numbers are in no source: {', '.join(strange[:5])}.")
    # "Is it 90 days?" must not turn into "yes, 90 days": amounts and periods count only if the shop gave them.
    given = numbers(facts)
    if echoed := [n for n in dict.fromkeys(AMOUNT.findall(body)) if _plain(n) in allowed and _plain(n) not in given]:
        out.problems.append(f"Only the customer said this, no source confirms it: {', '.join(echoed[:5])}.")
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

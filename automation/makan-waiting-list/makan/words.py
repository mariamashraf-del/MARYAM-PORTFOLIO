"""What patients write, checked without AI."""

import re
import unicodedata


def plain(text: str) -> str:
    """Removes differences that don't matter: diacritics, hamza forms, Arabic digits, punctuation, stretched letters."""
    t = unicodedata.normalize("NFKC", text or "")
    t = re.sub("[\u064b-\u0652\u0670\u0640]", "", t)
    t = t.translate(str.maketrans("أإآٱىةؤئ", "اااايهوي")).lower()
    t = "".join(str(unicodedata.digit(c)) if c.isdigit() and unicodedata.digit(c, None) is not None else c for c in t)
    t = re.sub(r"[^\w]+|_", " ", t)
    return re.sub(r"([^\W\d])\1{2,}", r"\1", t).strip()


def _set(words: str) -> frozenset[str]:
    return frozenset(words.split())


YES = _set(
    "تمام ايوه ايوا اه اها نعم ماشي موافق موافقه اوك اوكي اكيد اكد احجز احجزي احجزلي احجزيلي احجزوا احجزولي احجزوهولي مناسب يناسبني مناسبني حاضر ok okay yes yep yeah sure book aywa aiwa ah tamam mashy mashi akid e7gez e7gezly"
)
NO = _set("لا لاء مش موش بلاش مقدرش ماقدرش معتذر معتذره اعتذر للاسف no nope not cant can don dont cannot sorry msh mesh mish la laa la2")
CONDITION = _set("بس لكن لو بدل ينفع ممكن تاني غير قبل بعد بكره but if instead another later earlier could")
LEAVE = re.compile(r"(شيل\w*|امسح\w*|اخرج\w*|خرج\w*|متبعتو\w*|ماتبعتو\w*|remove|unsubscribe|stop)( |$)")
CANCEL = re.compile(r"(الغي|الغوا|الغاء|كنسل\w*|اعتذر عن|مش ه?(?:اقدر|قدر) اجي|cancel|can t (?:come|make it))")

# Shown with the number for an ambulance, at once and without waiting for a model. It is better to show it too often.
EMERGENCY = re.compile(
    r"(مش (?:قادر\w*|عارف\w*) (?:ا|ي|ت)?تنفس|ضيق (?:في |ف )?(?:ال)?(?:تنفس|نفس)|مش قادر\w* اخد نفسي|الم (?:شديد )?(?:في|ف) (?:ال)?صدر\w*|وجع (?:جامد )?(?:في|ف) (?:ال)?صدر\w*|نزيف|بنزف|اغم[يا]\w*|فقد\w* الوعي|تشنج\w*|طوارئ|طواري|اسعاف"
    r"|can t breathe|chest pain|bleeding|unconscious|passed out|seizure|emergency|ambulance)"
)


def is_emergency(text: str) -> bool:
    return bool(EMERGENCY.search(plain(text)))


def shows(intent: str, text: str) -> bool:
    """Do the patient's own words show this? A model's word alone never books, removes or cancels."""
    t = plain(text)
    words = set(t.split())
    if intent == "accept":
        return bool(words & YES or re.search("[👍👌✅]", text)) and not words & (NO | CONDITION) and not re.search(r"[\d?؟]", t + text)
    if intent == "leave_list":
        return bool(LEAVE.search(t))
    if intent == "cancel_appointment":
        return bool(CANCEL.search(t))
    return True

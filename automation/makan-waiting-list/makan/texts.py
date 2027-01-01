"""Everything Makan writes to patients. Fixed texts only: no model writes here.

Each text is also the template to register with WhatsApp; {name} becomes {{1}} and so on, in this order.
The service is never named, because the messages can appear on a locked screen.
"""

from datetime import datetime, timedelta

TEXTS: dict[str, dict[str, str]] = {
    "offer": {
        "ar": "أهلًا {name}، فضي معاد عند {doctor} {when}. لو يناسبك احجزه قبل {until}. المعاد لأول حد يرد، ولو مايناسبكش مكانك في القايمة محفوظ.",
        "en": "Hello {name}, an appointment with {doctor} is free {when}. If it suits you, book it before {until}. It goes to the first reply. If it doesn't suit you, you keep your place on the list.",
    },
    "offer_move": {
        "ar": "أهلًا {name}، فضي معاد بدري عند {doctor} {when}. لو حجزته قبل {until} هنلغي معادك الحالي ({old}). المعاد لأول حد يرد.",
        "en": "Hello {name}, an earlier appointment with {doctor} is free {when}. If you book it before {until}, we'll release your current one ({old}). It goes to the first reply.",
    },
    "won": {"ar": "تم يا {name}. معادك عند {doctor} {when}.", "en": "Done, {name}. Your appointment with {doctor} is {when}."},
    "gone": {"ar": "المعاد اتحجز لحد رد قبلك. مكانك في القايمة زي ما هو، وهنبعتلك أول ما يفضى معاد تاني.", "en": "Someone else answered first. You keep your place, and we'll write when another time is free."},
    "declined": {"ar": "ولا يهمك، مكانك في القايمة محفوظ.", "en": "No problem, you keep your place on the list."},
    "left": {"ar": "شلناك من قايمة الانتظار، ومش هنبعتلك عروض تاني. لو غيرت رأيك كلم الاستقبال.", "en": "You're off the waiting list and won't get more offers. Call the reception if you change your mind."},
    "ask_cancel": {"ar": "تحب نلغي معادك عند {doctor} {when}؟", "en": "Shall we cancel your appointment with {doctor} {when}?"},
    "cancelled": {"ar": "لغينا معادك عند {doctor} {when}. شكرًا إنك بلغتنا.", "en": "Your appointment with {doctor} {when} is cancelled. Thank you for telling us."},
    "kept": {"ar": "تمام، معادك زي ما هو.", "en": "Fine, your appointment stays as it is."},
    "tap": {"ar": "مش متأكدين إننا فهمنا. تحب المعاد ده؟ اختار من الزرارين.", "en": "We're not sure we understood. Would you like this time? Please use the buttons."},
    "to_staff": {"ar": "وصلتنا رسالتك، والاستقبال هيرد عليك.", "en": "We have your message. The reception will get back to you."},
    "medical": {"ar": "مانقدرش نرد على أسئلة طبية هنا. الاستقبال شاف رسالتك وهيكلمك. لو الحالة طارئة اتصل بالإسعاف 123 فورًا.", "en": "We can't answer medical questions here. The reception has your message and will call you. In an emergency, call an ambulance on 123 now."},
}  # fmt: skip

BUTTONS = {
    "yes": {"ar": "احجزلي", "en": "Book it"},
    "no": {"ar": "مايناسبنيش", "en": "It doesn't suit me"},
    "cancel": {"ar": "إلغاء المعاد", "en": "Cancel it"},
    "keep": {"ar": "خليه زي ما هو", "en": "Keep it"},
}
WITH_BUTTONS = {"offer": ("yes", "no"), "offer_move": ("yes", "no"), "tap": ("yes", "no"), "ask_cancel": ("cancel", "keep")}

DAYS_AR = ["الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت", "الأحد"]
MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]


def clock(t: datetime, lang: str) -> str:
    hour = t.hour % 12 or 12
    return f"{hour}:{t.minute:02} " + (("ص" if t.hour < 12 else "م") if lang == "ar" else ("am" if t.hour < 12 else "pm"))


def when(t: datetime, now: datetime, lang: str) -> str:
    """Both times in the clinic's time zone."""
    days = (t.date() - now.date()).days
    if lang == "ar":
        day = {0: "النهارده", 1: "بكرة"}.get(days, f"يوم {DAYS_AR[t.weekday()]} {t.day} {MONTHS_AR[t.month - 1]}")
        return f"{day} الساعة {clock(t, lang)}"
    day = {0: "today", 1: "tomorrow"}.get(days, f"on {t:%A} {t.day} {t:%B}")
    return f"{day} at {clock(t, lang)}"


def until(t: datetime, now: datetime, lang: str) -> str:
    # Rounded down, so nobody is promised more time than they have.
    t = t.replace(second=0, microsecond=0) if t - now > timedelta(minutes=2) else t
    return clock(t, lang) if t.date() == now.date() else when(t, now, lang)


def render(key: str, lang: str, vals: dict[str, str]) -> str:
    return TEXTS[key][lang].format(**vals)


def order_of(key: str) -> list[str]:
    """The names of the values, in the order they appear in the text."""
    import string

    return [f for _, f, _, _ in string.Formatter().parse(TEXTS[key]["ar"]) if f]

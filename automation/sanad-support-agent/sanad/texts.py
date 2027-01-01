"""Everything that is said without the model."""

T = {
    "ar": {
        "handed": "حوّلت المحادثة لزميل من الفريق، ومعاه كل اللي اتقال. هيرد عليك هنا.",
        "handed_danger": "افصل التيار من اللوحة ومتستخدمش المنتج. حوّلت المحادثة لزميل وهيتابع معاك النهارده.",
        "back": "سند رجع معاك في المحادثة.",
        "sent_to_team": "الطلب وصل لزميل يراجعه، وهنرد عليك هنا خلال يوم عمل واحد.",
        "refund_item": "اتردّ لك {amount} جنيه. رقم العملية {reference}.",
        "cancel_order": "الطلب {order} اتلغى. رقم العملية {reference}.",
        "change_address": "عنوان الطلب {order} اتغيّر. رقم العملية {reference}.",
        "declined": "الزميل راجع الطلب، ومش هنقدر ننفذه.",
        "changed": "حالة الطلب اتغيرت قبل التنفيذ، فمانفذناش حاجة. اكتب لنا لو محتاج حاجة تانية.",
        "failed": "مقدرناش ننفذ الطلب دلوقتي. زميل من الفريق هيكمله معاك.",
    },
    "en": {
        "handed": "I’ve passed this chat to a colleague, with everything you wrote. They will answer you here.",
        "handed_danger": "Switch off the power at the board and don’t use the product. A colleague has this chat now and will look after it today.",
        "back": "Sanad is back in this chat.",
        "sent_to_team": "A colleague will check the request and answer here within one working day.",
        "refund_item": "We’ve refunded {amount} EGP. Reference {reference}.",
        "cancel_order": "Order {order} is cancelled. Reference {reference}.",
        "change_address": "The address of order {order} is changed. Reference {reference}.",
        "declined": "A colleague checked the request, and we can’t do it.",
        "changed": "The order changed in the meantime, so nothing was done. Write to us if you need something else.",
        "failed": "We couldn’t complete this right now. A colleague will finish it with you.",
    },
}


def say(language: str, key: str, **values) -> str:
    return T[language][key].format(**values)


def money(amount) -> str:
    return f"{amount:,.2f}".removesuffix(".00")

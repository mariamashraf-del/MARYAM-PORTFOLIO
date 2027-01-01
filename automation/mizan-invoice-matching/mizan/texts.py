"""Words for people: the differences by name, the letter to a supplier, the weekly report."""

from decimal import Decimal

FINDING = {
    "price_high": ("سعر أعلى من المتفق عليه", "Price above the order"),
    "quantity_high": ("كمية أكبر من اللي وصل", "More invoiced than received"),
    "not_ordered": ("صنف مش في أمر الشراء", "Item not on the order"),
    "line_sum": ("حساب بند غلط", "A line is calculated wrong"),
    "net_sum": ("مجموع البنود غلط", "Lines don't add up"),
    "tax_sum": ("حساب الضريبة غلط", "VAT is calculated wrong"),
    "total_sum": ("الإجمالي محسوب غلط", "Total is added up wrong"),
    "bank_changed": ("الحساب البنكي اتغير", "Bank account has changed"),
    "duplicate": ("فاتورة متكررة", "Same invoice number twice"),
    "maybe_duplicate": ("ممكن تكون متكررة", "Possibly the same invoice twice"),
    "other_sender": ("إيميل مختلف عن المسجل", "Sent from another address"),
    "supplier_unknown": ("مورد مش مسجل", "Unknown supplier"),
    "order_missing": ("مفيش رقم أمر شراء", "No order number"),
    "order_unknown": ("أمر الشراء مش موجود", "Order doesn't exist"),
    "order_other_supplier": ("أمر الشراء لمورد تاني", "Order belongs to another supplier"),
    "missing": ("بيانات ناقصة", "Something couldn't be read"),
    "not_invoice": ("مش فاتورة", "Not an invoice"),
    "unreadable": ("الملف مش مقروء", "File can't be read"),
    "over_auto_limit": ("المبلغ محتاج موافقة", "Amount needs approval"),
    "over_clerk_limit": ("المبلغ محتاج موافقة المدير", "Amount needs the manager"),
    "not_positive": ("المبلغ صفر أو بالسالب", "Zero or negative amount"),
}


def egp(n) -> str:
    return f"{Decimal(str(n)):,.2f}"


def amount(n) -> str:
    return f"{Decimal(str(n)).normalize():,f}"


def _problem(x: dict, doc: dict, ar: bool) -> str | None:
    """One sentence for the supplier. Differences that concern only us are left out."""
    line = doc["lines"][x["line"]] if "line" in x else None
    name = (line.get("name_ar" if ar else "name_en") or line["item"]["value"]) if line else ""
    sums = {
        "net_sum": ("مجموع البنود", "The sum of the lines"),
        "tax_sum": ("ضريبة القيمة المضافة", "The VAT"),
        "total_sum": ("الإجمالي", "The total"),
    }
    match x["code"]:
        case "price_high":
            return (
                f"{name}: سعر الوحدة في الفاتورة {egp(x['invoice'])}، وفي أمر الشراء {egp(x['should'])}."
                if ar
                else f"{name}: the invoice has a unit price of {egp(x['invoice'])}, the order has {egp(x['should'])}."
            )
        case "quantity_high":
            return (
                f"{name}: الكمية في الفاتورة {amount(x['invoice'])}، والكمية المستلمة اللي لسه ماتفوترتش {amount(x['should'])}."
                if ar
                else f"{name}: the invoice has a quantity of {amount(x['invoice'])}. We received {amount(x['should'])} that are not invoiced yet."
            )
        case "not_ordered":
            return f"{name}: الصنف ده مش موجود في أمر الشراء." if ar else f"{name}: this item is not on the order."
        case "line_sum":
            return (
                f"{name}: الكمية في السعر تساوي {egp(x['should'])}، والمكتوب {egp(x['invoice'])}."
                if ar
                else f"{name}: quantity times price is {egp(x['should'])}, the invoice says {egp(x['invoice'])}."
            )
        case "net_sum" | "tax_sum" | "total_sum":
            label = sums[x["code"]][0 if ar else 1]
            return (
                f"{label}: المفروض {egp(x['should'])}، والمكتوب {egp(x['invoice'])}."
                if ar
                else f"{label} should be {egp(x['should'])}, the invoice says {egp(x['invoice'])}."
            )
        case "order_missing":
            return "الفاتورة مفيهاش رقم أمر الشراء." if ar else "The order number is missing."
    return None


def letter(doc: dict) -> tuple[str, str]:
    """A draft to the supplier, in the language of their invoice. A person reads and sends it."""
    import re

    ar = bool(re.search(r"[\u0621-\u064a]", " ".join(x["item"]["value"] or "" for x in doc["lines"]))) and not re.search(
        r"[A-Za-z]{4}", " ".join(x["item"]["value"] or "" for x in doc["lines"])
    )
    number = (doc["fields"].get("number") or {}).get("value") or "?"
    points = [p for x in doc["findings"] if (p := _problem(x, doc, ar))]
    listed = "\n".join(f"- {p}" for p in points)
    who = doc["supplier"]["name_ar" if ar else "name_en"] if doc["supplier"] else ""
    if ar:
        return (
            f"تصحيح الفاتورة {number}",
            f"السادة {who}،\n\nراجعنا الفاتورة {number} ولقينا الآتي:\n\n{listed}\n\nبرجاء إرسال فاتورة مصححة بنفس الرقم. لو عندكم رأي مختلف، ردوا على الإيميل ده.\n\nشكرًا،\nحسابات ركن القهوة",
        )
    return (
        f"Please correct invoice {number}",
        f"Dear {who},\n\nWe checked invoice {number} and found this:\n\n{listed}\n\nPlease send a corrected invoice with the same number. If you see it differently, just reply to this email.\n\nThank you,\nRukn Coffee, accounts",
    )

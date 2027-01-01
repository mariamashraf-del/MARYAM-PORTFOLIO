"""A model made of rules, so that the demo runs without any AI. It speaks the same protocol, and is no smarter than it looks.

Tests put exact replies in `script`, including bad ones, to see what Sanad does with them.
"""

import json
import re
import uuid

script: list[dict] = []
asked: list[list[dict]] = []
NO = {
    "too_late": ("المدة المسموحة عدت، فمش هينفع نرجع المنتج ده.", "The time allowed for this has passed, so we can’t refund it."),
    "already_shipped": (
        "الطلب خرج مع شركة الشحن، فمش هينفع نغيره. تقدر ترفض الاستلام ومش هتدفع حاجة.",
        "The order is already with the courier, so it can’t be changed. You can refuse the parcel and pay nothing.",
    ),
    "already_cancelled": ("الطلب ده ملغي بالفعل.", "This order is cancelled already."),
    "already_refunded": ("المنتج ده مبلغه رجع قبل كده.", "This item was refunded before."),
    "already_requested": ("نفس الطلب مفتوح بالفعل، وزميل بيراجعه.", "The same request is open already, and a colleague is checking it."),
    "not_returnable": ("المنتج ده مابيترجعش لو السبب تغيير رأي.", "This product can’t be returned for a change of mind."),
    "not_delivered_yet": ("الطلب لسه ماوصلش، فمفيش حاجة نرجعها دلوقتي.", "The order hasn’t arrived yet, so there is nothing to refund."),
    "address_incomplete": (
        "محتاج العنوان كامل: رقم العمارة والشارع والمنطقة.",
        "I need the full address: building number, street and area.",
    ),
}
STATUS = {
    "preparing": ("بيتجهز", "being prepared"),
    "shipped": ("خرج مع شركة الشحن", "with the courier"),
    "delivered": ("اتسلّم", "delivered"),
    "cancelled": ("ملغي", "cancelled"),
}


def reply(messages: list[dict]) -> dict:
    asked[:] = [messages]
    if script:
        step = script.pop(0)
        if step.get("garbage"):
            return {"oops": True}
        return _shape(step.get("text", ""), step.get("calls", []))
    return _shape(*_think(messages))


def _shape(text: str, calls: list[dict]) -> dict:
    out = [
        {
            "id": uuid.uuid4().hex,
            "type": "function",
            "function": {"name": c["name"], "arguments": json.dumps(c.get("args", {}), ensure_ascii=False)},
        }
        for c in calls
    ]
    return {
        "choices": [{"message": {"role": "assistant", "content": text, "tool_calls": out}}],
        "usage": {"prompt_tokens": 900, "completion_tokens": 40},
    }


def _call(name: str, **args):
    return "", [{"name": name, "args": args}]


def _think(messages: list[dict]) -> tuple[str, list[dict]]:
    last = max(i for i, m in enumerate(messages) if m["role"] == "user")
    text = re.sub("[أإآ]", "ا", messages[last]["content"].lower()).translate(str.maketrans("٠١٢٣٤٥٦٧٨٩ةى", "0123456789هي"))
    en = not re.search("[ء-ي]", text)
    say = lambda ar, e: (e if en else ar, [])  # noqa: E731
    got = [(m["name"], json.loads(m["content"])) for m in messages[last:] if m["role"] == "tool"]
    has = lambda p: re.search(p, text)  # noqa: E731
    if text.startswith("(system)"):
        return _call("hand_to_person", reason="cannot_help", summary="Could not give a safe answer.")
    if has("حريق|شرار|دخان|كهربتني|burn|spark|smoke"):
        return _call("hand_to_person", reason="danger", summary="The customer reports a burning smell, smoke or sparks.")
    if has("كلم.{0,8}(حد|شخص|موظف|خدمه)|موظف|بني ادم|human|person|agent|someone"):
        return _call("hand_to_person", reason="asked_for_person", summary="The customer asked for a person.")
    if got and got[-1][0] in ("refund_item", "cancel_order", "change_address"):
        r = got[-1][1]
        if r.get("done"):
            return say("كده تمام. لو محتاج أي حاجة تانية أنا معاك.", "That’s taken care of. Is there anything else I can help with?")
        if r.get("why") == "waiting_for_colleague":
            return say(
                "طلبك عند الزميل دلوقتي. لو محتاج حاجة تانية لحد ما يرد، اكتبلي.",
                "Your request is with a colleague now. If you need anything else meanwhile, write to me.",
            )
        return say(
            *NO.get(r.get("why"), ("تمام، مش هننفذ حاجة. أقدر أساعدك في إيه؟", "All right, nothing will be done. How else can I help?"))
        )
    refund = has(
        "مكسور|كسر|اتكسر|فلوسي|استرجاع المبلغ|ناقص|وصل غلط|منتج غلط|مش عاجب|ارجع ال|broken|damaged|refund|money back|missing|wrong item|return the|return my"
    )
    cancel, move = has("الغ[يا]|كنسل|cancel"), has("(غير|تغيير|عدل|تعديل).{0,15}(عنوان)|(change|update|new).{0,15}address")
    rule = has("كام يوم|كم يوم|ايه سياس|هل|ازاي|ينفع ارجع|امتي|بتاخد|how long|how do|how many|policy|can i return|what|do you|much")
    where = has("فين|وصل فين|هيوصل|تتبع|where|track|arrive|status")
    about_order = (refund or cancel or move or where) and not (rule and not has(r"\d{4}|طلبي|اوردري|الاوردر|my order"))
    skip = ("search_help",) if about_order else ("list_orders", "get_order")
    got = [g for g in got if g[0] not in skip]
    if about_order:
        if not got:
            return _call("list_orders")
        if got[-1][0] == "get_order":
            return _about(got[-1][1], say)
        found = got[-1][1].get("orders", [])
        if (n := re.search(r"\d{4,}", text)) and n[0] not in [o["order_id"] for o in found]:
            return _call("get_order", order_id=n[0])
        want = "preparing" if cancel or move else "delivered" if refund else None
        named = [o for o in found if o["order_id"] in text]
        items = [(o, i) for o in found for i in o["items"] if _named(i, text)]
        pick = named or [o for o, _ in items if not want or o["status"] == want] or [o for o in found if o["status"] == want]
        if where and not (refund or cancel or move):
            pick = named or [o for o in found if o["status"] in ("shipped", "preparing")] or found
            return (
                _call("get_order", order_id=pick[0]["order_id"])
                if pick
                else say("مش لاقي طلبات على حسابك.", "I can’t find any orders on your account.")
            )
        if not pick:
            return say("تقصد أنهي طلب؟ ابعتلي رقمه.", "Which order do you mean? Please send me its number.")
        o = pick[0]
        if cancel:
            return _call("cancel_order", order_id=o["order_id"])
        if move:
            new = re.search(r"(?:الي|لـ|ل|خليه|to|:)\s*(.*\d.*)", messages[last]["content"])
            return _call("change_address", order_id=o["order_id"], address=new[1].strip()) if new else say(*NO["address_incomplete"])
        item = next((i for i in o["items"] if _named(i, text)), None) or (o["items"][0] if len(o["items"]) == 1 else None)
        if not item:
            names = " / ".join(i["name_en" if en else "name_ar"] for i in o["items"])
            return say(f"أنهي منتج من الطلب {o['order_id']}؟ {names}", f"Which item of order {o['order_id']}? {names}")
        reason = (
            "changed_mind"
            if has("مش عاجب|غيرت راي|changed my mind|don't like|return my|return the")
            else "missing_item"
            if has("ناقص|missing")
            else "wrong_item"
            if has("غلط|wrong")
            else "damaged"
        )
        return _call("refund_item", order_id=o["order_id"], sku=item["sku"], quantity=1, reason=reason)
    if has("^(اهلا|السلام|صباح|مساء|هاي|hi|hello|hey)") and len(text) < 30:
        return say(
            "أهلًا! أنا سند، مساعد سراج الآلي. أقدر أساعدك في الطلبات والإرجاع والشحن.",
            "Hello! I’m Sanad, Seraj’s automatic assistant. I can help with orders, returns and delivery.",
        )
    if has("^(شكرا|متشكر|تسلم|thank)"):
        return say("العفو! لو محتاج حاجة تانية أنا موجود.", "You’re welcome! I’m here if you need anything else.")
    if not got:
        return _call("search_help", query=messages[last]["content"][:200])
    if not (sections := got[-1][1].get("sections")):
        return _call("hand_to_person", reason="cannot_help", summary="No help page answers this question.")
    return f"{' '.join(re.split(r'(?<=[.])\s', sections[0]['text'])[:3])} [{sections[0]['id']}]", []


def _named(item: dict, text: str) -> bool:
    names = {"MADA-LAMP": "مدي|mada", "SAHAR-LAMP": "سهر|sahar", "NOJOUM-CH": "نجف|نجوم|chandelier|nojoum", "BULB-E27": "لمبه|لمبات|bulb"}
    return bool(re.search(names.get(item["sku"], "$^"), text))


def _about(o: dict, say):
    if "error" in o:
        return say("مش لاقي الطلب ده على حسابك. ممكن تراجع الرقم؟", "I can’t find that order on your account. Could you check the number?")
    ar, en = STATUS[o["status"]]
    if o["status"] == "shipped":
        return say(
            f"الطلب {o['order_id']} {ar}، ورقم التتبع {o['tracking']}. المتوقع يوصل {o['expected']}.",
            f"Order {o['order_id']} is {en}. Tracking number {o['tracking']}, expected on {o['expected']}.",
        )
    if o["status"] == "preparing":
        return say(
            f"الطلب {o['order_id']} {ar}، والمتوقع يوصل {o['expected']}.", f"Order {o['order_id']} is {en} and expected on {o['expected']}."
        )
    return say(f"الطلب {o['order_id']} {ar}.", f"Order {o['order_id']} is {en}.")

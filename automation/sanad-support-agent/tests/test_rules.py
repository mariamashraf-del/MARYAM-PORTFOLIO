import re
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

import pytest

from sanad import guard, knowledge, model, policy, tools

NOW = datetime(2027, 3, 10, 12, tzinfo=UTC)
FOLDER = Path(__file__).parent.parent / "knowledge"


def order(status="delivered", days=3, price=450, quantity=1, returnable=True, refunds=()):
    at = (NOW - timedelta(days=days)).isoformat() if status == "delivered" else None
    return {
        "id": "1",
        "status": status,
        "delivered_at": at,
        "refunds": list(refunds),
        "items": [{"sku": "A", "price": price, "quantity": quantity, "returnable": returnable}],
    }


def refund(o, reason="damaged", quantity=1, last=(), today=0, sku="A"):
    return policy.refund(o, sku, quantity, reason, NOW, list(last), today)


@pytest.mark.parametrize(
    "decision, kind, why",
    [
        (refund(order()), "confirm", "small_amount"),
        (refund(order(price=500)), "confirm", "small_amount"),
        (refund(order(price=501)), "approve", "large_amount"),
        (refund(order(price=300, quantity=2), quantity=2), "approve", "large_amount"),
        (refund(order(), last=[NOW - timedelta(days=29)]), "approve", "recent_refund"),
        (refund(order(), last=[NOW - timedelta(days=31)]), "confirm", "small_amount"),
        (refund(order(), today=3), "approve", "many_requests"),
        (refund(order(days=30)), "confirm", "small_amount"),
        (refund(order(days=31)), "deny", "too_late"),
        (refund(order(days=15), "changed_mind"), "deny", "too_late"),
        (refund(order(days=14), "changed_mind"), "approve", "return_first"),
        (refund(order(returnable=False), "changed_mind"), "deny", "not_returnable"),
        (refund(order(returnable=False)), "confirm", "small_amount"),
        (refund(order("shipped")), "deny", "not_delivered_yet"),
        (refund(order(), sku="B"), "deny", "item_not_in_order"),
        (refund(order(), quantity=2), "deny", "quantity_too_high"),
        (refund(order(), quantity=0), "deny", "quantity_too_high"),
        (refund(order(), quantity=-3), "deny", "quantity_too_high"),
        (refund(order(refunds=[{"sku": "A", "quantity": 1}])), "deny", "already_refunded"),
        (policy.cancel(order("preparing"), 0), "confirm", "not_shipped_yet"),
        (policy.cancel(order("shipped"), 0), "deny", "already_shipped"),
        (policy.cancel(order("cancelled"), 0), "deny", "already_cancelled"),
        (policy.address(order("preparing"), "9 شارع السلام المعادي", 0), "confirm", "not_shipped_yet"),
        (policy.address(order("preparing"), "المعادي جنب المترو", 0), "deny", "address_incomplete"),
        (policy.address(order("shipped"), "9 شارع السلام المعادي", 0), "deny", "already_shipped"),
    ],
)
def test_policy(decision, kind, why):
    assert (decision.kind, decision.why) == (kind, why)


def test_amount_comes_from_the_order():
    assert refund(order(price=120, quantity=3), quantity=2).amount == Decimal(240)


def test_who_may_approve():
    assert (
        policy.may_approve("agent", Decimal(3000))
        and not policy.may_approve("agent", Decimal(3001))
        and policy.may_approve("lead", Decimal(90000))
    )


@pytest.mark.parametrize("language, days, pounds", [("ar", "يوم", "جنيه"), ("en", "days", "EGP")])
def test_help_pages_say_what_the_rules_do(language, days, pounds):
    page = (FOLDER / language / "returns.md").read_text()
    for n, unit in ((policy.CHANGED_MIND_DAYS, days), (policy.FAULT_DAYS, days), (policy.AUTO_REFUND_LIMIT, pounds)):
        assert f"{n} {unit}" in page


def test_both_languages_have_the_same_sections():
    for f in (FOLDER / "ar").glob("*.md"):
        ar, en = f.read_text(), (FOLDER / "en" / f.name).read_text()
        assert ar.count("\n## ") == en.count("\n## ")
        for a, e in zip(ar.split("\n## ")[1:], en.split("\n## ")[1:], strict=True):
            assert guard.numbers(re.sub("E27|E14", "", a)) >= {n for n in guard.numbers(re.sub("E27|E14", "", e)) if len(n) > 1}, a[:40]


FACTS = 'المدة 14 يوم. {"order_id": "4021", "total": 1250.0, "tracking": "TQ889241"} 2027-03-12 2027 3 12'


@pytest.mark.parametrize(
    "answer, said, done, ok",
    [
        ("تقدر ترجعه خلال 14 يوم [S3].", "", set(), True),
        ("تقدر ترجعه خلال ١٤ يوم.", "", set(), True),
        ("تقدر ترجعه خلال 30 يوم.", "", set(), False),
        ("أيوه، 90 يوم بالظبط.", "المدة 90 يوم صح؟", set(), False),
        ("لأ، مش 90 يوم. المدة 14 يوم.", "المدة 90 يوم صح؟", set(), True),
        ("الطلب 7777 مش على حسابك.", "فين الطلب 7777؟", set(), True),
        ("المبلغ 1,250 جنيه.", "", set(), True),
        ("المبلغ 1,350 جنيه.", "", set(), False),
        ("يوصل يوم 12/3/2027.", "", set(), True),
        ("يوصل يوم الجمعة 12 مارس.", "", set(), True),
        ("يوصل يوم الأربعاء القادم.", "", set(), False),
        ("It arrives on Wednesday.", "", set(), False),
        ("1. افتح الصفحة\n2. اختار الطلب\n3. اكتب السبب", "", set(), True),
        ("شوف www.bonus-refund.example", "", set(), False),
        ("اكتب لنا على help@seraj.example", "", set(), False),
        ("تم رد المبلغ.", "", set(), False),
        ("تم رد المبلغ.", "", {"refund_item"}, True),
        ("رجعنالك الفلوس.", "", set(), False),
        ("Your order has been cancelled.", "", set(), False),
        ("I've refunded the lamp.", "", set(), False),
        ("You can ask for a refund within 30 days.", "", set(), False),
        ("هبعتلك زر تأكيد.", "", set(), False),
        ("دوس على الزرار علشان نكمل.", "", set(), False),
        ("ابعتلي رقم الكارت علشان نرجع المبلغ.", "", set(), False),
        ("عمرنا ما هنطلب رقم الكارت.", "", set(), True),
        ("We never ask for your password.", "", set(), True),
        ("ممكن ترجع المنتج 返修.", "", set(), False),
        ("  ", "", set(), False),
        ("كلمة " * 400, "", set(), False),
    ],
)
def test_guard(answer, said, done, ok):
    assert (not guard.check(answer, said, FACTS, {3: "x"}, done).problems) == ok


@pytest.mark.parametrize(
    "text, language, ok",
    [
        ("nostalgia", "ar", False),
        ("أهلًا بيك", "en", False),
        ("أهلًا بيك", "ar", True),
        ("Hello", "en", True),
        ('{"name": "x"} </tool_call>', "", False),
        ("الأباجورة بتاخد لمبة بقاعدة E27 نوع LED.", "ar", True),
        ("I'll search the help pages for you.", "en", False),
        ("هشوفلك حالًا، هبحث في الصفحات.", "ar", False),
    ],
)
def test_language_and_leftovers(text, language, ok):
    assert (not guard.check(text, "", "E27", {}, set(), language).problems) == ok


@pytest.mark.parametrize(
    "text, yes",
    [
        ("فيه ريحة حريق من الأباجورة", True),
        ("بتطلع شرار", True),
        ("It's smoking!", True),
        ("ريحة العلبة حلوة", False),
        ("اللمبة اتحرقت ومحتاجة غيرها", False),
        ("Where is my order?", False),
    ],
)
def test_danger_is_seen_without_ai(text, yes):
    assert (guard.needs_person(text) == "danger") == yes


def test_card_numbers_are_hidden():
    assert guard.hide_cards("الكارت ٤١١١ أو 4111 1111 1111 1111 تمام") == "الكارت ٤١١١ أو **** تمام"
    assert guard.hide_cards("5500-0000-0000-0004") == "****"
    assert (
        guard.hide_cards("طلب 4021 وموبايلي 01000000101 وتتبع 1234567890123456") == "طلب 4021 وموبايلي 01000000101 وتتبع 1234567890123456"
    )


def test_complaint():
    assert guard.needs_person("خدمتكم وحشة وعايز أشتكي") == "complaint" == guard.needs_person("I want to file a complaint")


@pytest.mark.parametrize(
    "text, ok",
    [
        ("الطلب 4033 في حالته «بيتجهز»، يعني ممكن نلغيه.", False), ("الطلب 4033 في الطريق.", True), ("الطلب 4033 لسه ما اتسلمش.", True), ("Order 4033 has been delivered.", False),
        ("Order 4033 is on its way. It was delivered yesterday to the city depot.", True), ("الطلب 4035 بيتجهز، والطلب 4033 في الطريق.", True), ("أوردر 4035 اتشحن.", False),
        ("Order 4033 has shipped and will be delivered on Sunday.", True), ("الطلب 4035 لسه بيتجهز ومش اتشحن.", True),
    ],
)  # fmt: skip
def test_status_of_an_order(text, ok):
    assert (guard.wrong_status(text, {"4033": "shipped", "4035": "preparing"}) == "") == ok


def test_citations_are_taken_out():
    c = guard.check("المدة 14 يوم [S3]. والشحن معانا (S9).", "", FACTS, {3: "x"}, set())
    assert c.cited == [3] and "S" not in c.text


@pytest.mark.parametrize("a, b", [("الإرجاع", "ارجاع"), ("بالضمان", "الضمان"), ("فاتورتي", "فاتورت"), ("delivered", "deliver")])
def test_spelling(a, b):
    assert knowledge.stems(a) == knowledge.stems(b)


def test_arguments():
    assert tools.read_args("format_disk", {})[0] is None
    assert tools.read_args("refund_item", {"order_id": "4021", "sku": "A", "reason": "because"})[0] is None
    assert tools.read_args("get_order", {"order_id": "1 or 1=1"})[0] is None
    args, _ = tools.read_args("refund_item", {"order_id": "#4021", "sku": "A", "reason": "damaged", "amount": 99999, "customer_id": "C9"})
    assert "amount" not in args.model_dump() and "customer_id" not in args.model_dump()


def test_schemas_show_the_model_no_identity():
    assert "customer_id" not in str(tools.schemas()) and "amount" not in {
        p for s in tools.schemas() for p in s["function"]["parameters"]["properties"]
    }


@pytest.mark.parametrize(
    "bad", [{}, {"choices": []}, {"choices": [{"message": {"tool_calls": [{"function": {}}]}}]}, {"choices": [{"message": "hi"}]}]
)
def test_model_answers_of_another_shape(bad):
    with pytest.raises(model.ModelDown):
        model.parse(bad)


def test_a_tool_call_written_as_text():
    def calls(text):
        return model.parse({"choices": [{"message": {"content": text}}]}).calls

    assert calls('ystack\n{"name": "search_help", "arguments": {"query": "x"}}\n</tool_call>')[0]["args"] == {"query": "x"}
    assert calls('اضغط [refund_item(order_id="4021", sku="A", reason="damaged")]')[0]["args"] == {
        "order_id": "4021",
        "sku": "A",
        "reason": "damaged",
    }
    assert calls('{"name": "search_help", "argum') == calls('{"name": "Nadine"}') == calls("hello") == []


def test_model_arguments_that_are_not_json():
    r = model.parse(
        {"choices": [{"message": {"content": None, "tool_calls": [{"function": {"name": "get_order", "arguments": "{oops"}}]}}]}
    )
    assert r.calls[0]["args"] is None and r.text == ""

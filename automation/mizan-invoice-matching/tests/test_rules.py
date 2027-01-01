"""The rules on their own: reading values, finding fields, comparing. No services needed."""

import json
from datetime import date, datetime
from decimal import Decimal as D
from pathlib import Path

import pytest

from mizan import config, finder, matching, pointer, reader, report, texts, values

from .paper import invoice, pdf

ROOT = Path(__file__).parent.parent
DATA = json.loads((ROOT / "samples/data.json").read_text())


@pytest.mark.parametrize(
    "text, meaning",
    [
        ("1,234.50", ["1234.50"]), ("1.234,50", ["1234.50"]), ("١٬٢٣٤٫٥٠", ["1234.50"]), ("12,345,678.90", ["12345678.90"]), ("780.00", ["780.00"]), ("780,5", ["780.5"]),
        ("1.250", ["1250", "1.250"]), ("5,000", ["5000", "5.000"]), ("240", ["240"]), ("EGP 50", ["50"]), ("50.00EGP", ["50.00"]), ("-20.00", ["-20.00"]),
        ("14%", []), ("PO-1041", []), ("1,23,4.5", []), ("12.", []), ("", []), ("1" * 13, []), ("1.2.3", []),
    ],
)  # fmt: skip
def test_amounts(text, meaning):
    assert values.amounts(text) == [D(m) for m in meaning]


@pytest.mark.parametrize(
    "text, day",
    [
        ("05/12/2026", date(2026, 12, 5)), ("2026-12-05", date(2026, 12, 5)), ("٠٥/١٢/٢٠٢٦", date(2026, 12, 5)), ("5 December 2026", date(2026, 12, 5)), ("5th Dec, 2026", date(2026, 12, 5)), ("December 5, 2026", date(2026, 12, 5)),
        ("5 ديسمبر 2026", date(2026, 12, 5)), ("31/02/2026", None), ("12/25/2026", None), ("05/12/26", None), ("hello", None),
    ],
)  # fmt: skip
def test_dates(text, day):
    assert values.a_date(text) == day


def test_bank_account_needs_right_check_digits():
    good = DATA["suppliers"]["S1"]["iban"]
    assert values.iban(" ".join(good[i : i + 4] for i in range(0, 29, 4))) == good
    assert values.iban(good[:-1] + "9") is None and values.iban(good[:-1]) is None and values.iban("DR-2231") is None


def test_same_number_in_other_writing():
    assert values.key("DR-2231") == values.key("dr 2231") == values.key("DR/2231") == values.key("DR-٢٢٣١") != values.key("DR-2232")
    assert values.key("AO-798") == values.key("A0-798") and values.key("I-17") == values.key("1-l7")


def test_reading_order_of_arabic():
    assert reader.logical("ﻢﻗر") == "رقم"
    assert reader.logical("2291-ف") == "ف-2291"
    assert reader.logical("ﻲﻟﺎﻤﺟﻹا") == "الإجمالي"
    assert reader.logical("DR-2231") == "DR-2231"


def read(file: bytes) -> tuple[dict, list]:
    words = finder.number_words(reader.read(file)["pages"])
    return finder.find(words, config.OWN_TAX_NO, config.ORDER_PATTERN), words


def plainly(found):
    return {k: f.value for k, f in found["fields"].items()}


@pytest.mark.parametrize("doc", [d for d in DATA["documents"] if d["layout"] not in ("chatty", "statement")], ids=lambda d: d["file"])
def test_samples(doc):
    found, _ = read((ROOT / f"samples/{doc['file']}.pdf").read_bytes())
    f, s = plainly(found), DATA["suppliers"][doc["supplier"]]
    lines = [[D(x[n].value) for n in ("quantity", "price", "amount")] for x in found["lines"]]
    assert lines == [[D(q), D(p), D(q) * D(p)] for _, q, p in doc["lines"]]
    net = sum(x[2] for x in lines)
    assert (f["number"], f["date"], f["order"], f["tax_no"], f["iban"]) == (
        doc["number"],
        doc["date"],
        doc["po"],
        s["tax_no"],
        doc.get("iban", s["iban"]),
    )
    assert (
        D(f["net"]) == net
        and D(f["tax"]) == values.cents(net * D("0.14"))
        and D(f["total"]) == net + D(f["tax"]) + D(doc.get("total_plus", 0))
    )


def test_every_value_keeps_its_place():
    found, words = read(invoice("DR-1", "PO-1041", [("Brazil Santos beans", 12, 48000)]))
    by_id = {w.id: w for w in words}
    assert [by_id[i].text for i in found["fields"]["total"].words] == ["6,566.40"]
    assert [by_id[i].text for i in found["lines"][0]["quantity"].words] == ["12"]


def test_statement_is_no_invoice():
    assert read((ROOT / "samples/13-statement.pdf").read_bytes())[0]["kind"] == "other"


@pytest.mark.parametrize(
    "file, reason",
    [
        (b"hello", "type"),
        (b"MZ\x90", "type"),
        (b"%PDF-1.4 broken", "damaged"),
        (b"\x89PNG\r\n\x1a\nbroken", "damaged"),
        (b"", "type"),
        (pdf([(50, 50, "x")], pages=13), "pages"),
    ],
)
def test_files_that_cannot_be_read(file, reason):
    with pytest.raises(reader.Unreadable, match=reason):
        reader.read(file)


def test_reader_gets_no_secrets(monkeypatch):
    monkeypatch.setenv("MAIL_PASSWORD", "x")
    monkeypatch.setenv("DATABASE_URL", "x")
    assert not {"MAIL_PASSWORD", "DATABASE_URL", "SESSION_SECRET"} & reader._little_env().keys()


# ---- the model only points ----
ODD = ("Our ref", "All the goodies", "The state's share", "We'd love to get")


def odd(**kw):
    found, words = read(invoice("204", "PO-1048", [("Butter croissant", 120, 1800), ("Lemon cake", 10, 21000)], words=ODD, **kw))
    marks = {}
    for w in words:
        marks.setdefault(w.text, w.id)
    answer = {
        "number": marks["204"],
        "date": marks["05/12/2026"],
        "net": marks["4,260.00"],
        "tax": marks["596.40"],
        "total": marks["4,856.40"],
    }
    answer["lines"] = [
        {"quantity": marks["120"], "price": marks["18.00"], "amount": marks["2,160.00"]},
        {"quantity": marks["10"], "price": marks["210.00"], "amount": marks["2,100.00"]},
    ]
    return found, words, marks, answer


def test_rules_leave_an_unknown_layout_open():
    assert {"number", "net", "tax", "total", "lines"} <= set(finder.missing(odd()[0]))


def test_model_points_and_code_reads():
    found, words, _, answer = odd()
    done = pointer.fill(found, words, answer, set())
    assert (
        finder.missing(done) == []
        and plainly(done)["total"] == "4856.40"
        and done["fields"]["total"].by == "ai"
        and [x["item"].value for x in done["lines"]] == ["Butter croissant", "Lemon cake"]
    )


def test_wrong_marks_never_become_values():
    """With the lines known, the sums find the right figures in spite of a wrong mark. Without them, nothing is taken."""
    for change in ({"total": "4,260.00"}, {"tax": "18.00"}, {"net": "120"}):
        found, words, marks, answer = odd()
        wrong = answer | {k: marks[v] for k, v in change.items()}
        done = plainly(pointer.fill(found, words, wrong, set()))
        assert (done["net"], done["tax"], done["total"]) == ("4260.00", "596.40", "4856.40")
        found, words, *_ = odd()
        assert {"net", "tax", "total"} <= set(finder.missing(pointer.fill(found, words, wrong | {"lines": []}, set())))


def scanned(found_words, seen, **kw):
    for w in found_words:
        if w.text == seen:
            for k, v in kw.items():
                setattr(w, k, v)
    return finder.find(found_words, config.OWN_TAX_NO, config.ORDER_PATTERN)


def test_doubtful_scan_needs_a_proof():
    file = invoice("DR-77", "PO-1041", [("Beans", 491, 155)])
    words = finder.number_words(reader.read(file)["pages"])
    # The point got lost, but a second look and the multiplication agree.
    assert scanned(words, "1.55", text="155", plain="155", sure=60, digits=("1.55",))["lines"][0]["price"].value == "1.55"
    words = finder.number_words(reader.read(file)["pages"])
    lines = scanned(words, "1.55", text="155", plain="155", sure=60)["lines"]
    assert lines[0]["price"].value is None and lines[0]["amount"].value == "761.05"  # a gap, not a guess
    words = finder.number_words(reader.read(file)["pages"])
    assert scanned(words, "DR-77", text="DR-71", plain="dr-71", sure=60)["fields"]["number"].value is None


def test_sums_find_a_total_whose_label_is_lost():
    words = finder.number_words(
        reader.read(invoice("DR-1", "PO-1041", [("Beans", 12, 48000)], words=("Invoice no:", "??", "???", "????")))["pages"]
    )
    f = plainly(finder.find(words, config.OWN_TAX_NO, config.ORDER_PATTERN))
    assert (f["net"], f["tax"], f["total"]) == ("5760.00", "806.40", "6566.40")


def test_a_wrong_sum_on_paper_stays_visible():
    words = finder.number_words(reader.read(invoice("DR-1", "PO-1041", [("Beans", 12, 48000)], total=700000))["pages"])
    assert plainly(finder.find(words, config.OWN_TAX_NO, config.ORDER_PATTERN))["total"] == "7000.00"


def test_half_a_table_is_dropped():
    found, words, _, answer = odd()
    assert pointer.fill(found, words, answer | {"lines": answer["lines"][:1]}, set())["lines"] == []


@pytest.mark.parametrize(
    "answer",
    [
        {},
        {"lines": "x", "net": "4,260.00"},
        {"number": 99999, "total": -1, "lines": [None, {"quantity": True}]},
        {"number": [1], "date": {"a": 1}, "lines": [{"quantity": 1, "price": 1, "amount": 1}]},
    ],
)
def test_nonsense_from_the_model_changes_nothing(answer):
    found, words, *_ = odd()
    done = pointer.fill(found, words, answer, set())
    assert {"net", "tax", "total", "lines"} <= set(finder.missing(done))


def test_own_tax_number_is_not_the_invoice_number():
    found, words, marks, answer = odd(note="Customer 512-330-771")
    assert pointer.fill(found, words, answer | {"number": marks["512-330-771"]}, {config.OWN_TAX_NO})["fields"]["number"].value is None


def test_rules_win_over_the_model():
    found, words = read(invoice("DR-1", "PO-1041", [("Beans", 12, 48000)]))
    other = next(w.id for w in words if w.text == "12")
    assert plainly(pointer.fill(found, words, {"number": other, "total": other, "lines": []}, set())) == plainly(found)


# ---- comparing ----
SUPPLIER = {"id": "S1"} | DATA["suppliers"]["S1"]
GOODS = [("BEAN-ETH", "10", "620.00"), ("BEAN-BRA", "12", "480.00")]


def an_order(lines=GOODS, supplier="S1", received=None):
    return {
        "id": "PO-1",
        "supplier": supplier,
        "lines": [
            {
                "sku": s,
                "name_en": DATA["items"][s][0],
                "name_ar": DATA["items"][s][1],
                "quantity": q,
                "price": p,
                "received": (received or {}).get(s, q),
            }
            for s, q, p in lines
        ],
    }


def a_doc(lines=GOODS, sender=SUPPLIER["email"], total=None, **fields):
    rows = [
        {
            "item": {"value": DATA["items"][s][0] if s in DATA["items"] else s},
            "quantity": {"value": q},
            "price": {"value": p},
            "amount": {"value": str(values.cents(D(q) * D(p)))},
        }
        for s, q, p in lines
    ]
    net = sum(D(r["amount"]["value"]) for r in rows)
    tax = values.cents(net * D("0.14"))
    f = {
        "number": "DR-1",
        "date": "2026-12-05",
        "order": "PO-1",
        "tax_no": SUPPLIER["tax_no"],
        "iban": SUPPLIER["iban"],
        "net": str(net),
        "tax": str(tax),
        "total": total or str(net + tax),
    } | fields
    return {
        "kind": "invoice",
        "sender": sender,
        "number_key": values.key(f["number"] or ""),
        "fields": {k: {"value": v} for k, v in f.items()},
        "lines": rows,
    }


def codes(doc, supplier=SUPPLIER, order=None, earlier=(), invoiced=None, aliases=None):
    return [
        x["code"]
        for x in matching.check(
            doc, supplier, an_order() if order is None else order or None, list(earlier), invoiced or {}, aliases or {}
        )[0]
    ]


def test_everything_fits():
    assert codes(a_doc()) == [] and matching.who_can([]) == "auto"


def test_price():
    assert codes(a_doc([("BEAN-ETH", "10", "650.00"), GOODS[1]])) == ["price_high"]
    assert codes(a_doc([("BEAN-ETH", "10", "622.00"), GOODS[1]])) == []  # within half a percent
    assert codes(a_doc([("BEAN-ETH", "10", "600.00"), GOODS[1]])) == []  # cheaper is fine


def test_quantity():
    assert codes(a_doc(), order=an_order(received={"BEAN-ETH": "9"})) == ["quantity_high"]
    assert codes(a_doc([("BEAN-ETH", "4", "620.00")])) == []  # part of an order
    assert codes(a_doc([("BEAN-ETH", "6", "620.00")]), invoiced={"BEAN-ETH": D(5)}) == ["quantity_high"]
    found = matching.check(a_doc([("BEAN-ETH", "6", "620.00")]), SUPPLIER, an_order(), [], {"BEAN-ETH": D(5)}, {})[0][0]
    assert (found["should"], found["difference"]) == ("5", "620.00")


def test_sums():
    assert codes(a_doc(total="20000.00")) == ["total_sum"]
    assert codes(a_doc(net="100.00", tax="14.00", total="114.00")) == ["net_sum"]
    doc = a_doc()
    doc["fields"] |= {"tax": {"value": "1000.00"}, "total": {"value": "12960.00"}}
    assert codes(doc) == ["tax_sum"]
    doc = a_doc()
    doc["lines"][0]["amount"]["value"] = "6300.00"
    assert "line_sum" in codes(doc)


def test_bank_and_sender():
    other = DATA["documents"][7]["iban"]
    assert codes(a_doc(iban=other)) == ["bank_changed"] and matching.who_can([{"code": "bank_changed"}]) == "manager"
    assert codes(a_doc(sender="someone@else.example")) == ["other_sender"] and codes(a_doc(sender=None)) == []


def test_duplicates():
    def e(**k):
        return matching.Earlier(**{"id": 1, "number_key": "x", "order_id": "PO-1", "total": D("13634.40"), "approved": True} | k)

    assert codes(a_doc(number="dr 1"), earlier=[e(number_key="dr1")]) == ["duplicate"]
    assert codes(a_doc(), earlier=[e()]) == ["maybe_duplicate"]
    assert codes(a_doc(), earlier=[e(order_id="PO-2")]) == codes(a_doc(), earlier=[e(total=D(5))]) == []


def test_order_and_supplier():
    assert codes(a_doc(order=None), order=False) == ["order_missing"] and codes(a_doc(), order=False) == ["order_unknown"]
    assert codes(a_doc(), order=an_order(supplier="S2")) == ["order_other_supplier"] and codes(a_doc(), supplier=None) == [
        "supplier_unknown"
    ]
    for code in ("order_missing", "order_unknown", "order_other_supplier", "supplier_unknown", "missing"):
        assert matching.who_can([{"code": code}]) == "nobody"


def test_missing_values_block():
    doc = a_doc(date=None)
    doc["lines"][1]["price"]["value"] = None
    found = matching.check(doc, SUPPLIER, an_order(), [], {}, {})[0]
    assert found[0] == {"code": "missing", "fields": ["date", "line 2"]}


def test_limits():
    lines = [("BEAN-BRA", "80", "480.00")]
    assert codes(a_doc(lines), order=an_order(lines)) == ["over_auto_limit"] and matching.who_can([{"code": "over_auto_limit"}]) == "clerk"
    lines = [("BEAN-BRA", "100", "480.00")]
    assert (
        codes(a_doc(lines), order=an_order(lines)) == ["over_clerk_limit"] and matching.who_can([{"code": "over_clerk_limit"}]) == "manager"
    )
    assert codes(a_doc([("BEAN-ETH", "0", "620.00")])) == ["not_positive"]


def paired(names, skus, prices=None, aliases=None):
    lines = [{"item": {"value": n}, "price": {"value": p}} for n, p in zip(names, prices or [None] * len(names), strict=True)]
    order = [{"sku": s, "name_en": DATA["items"][s][0], "name_ar": DATA["items"][s][1], "price": "1.00"} for s in skus]
    return [p["sku"] for p in matching.pair(lines, order, aliases or {})]


def test_names_are_matched():
    cups = ["CUP-8", "NP-12", "NP-13", "NP-14", "LID-8", "NP-15"]
    assert paired(["Paper cup 12 oz", "كوب ورقي 8 أونصة", "LID 8 oz CUP", "Paper cups 4oz"], cups) == ["NP-13", "CUP-8", "LID-8", "NP-12"]
    assert paired(["Paper cup"], cups) == [None]  # which size?
    assert paired(["Paper cup"], ["CUP-8", "LID-8"]) == ["CUP-8"]  # only one it can be
    assert paired(["Office chair"], cups) == [None]
    assert paired(["Ref. NP-14 something"], cups) == ["NP-14"] and paired(["NP-144"], cups) == [None]
    assert paired(["becher klein"], cups, aliases={"becher klein": "NP-12"}) == ["NP-12"]
    assert paired(["Paper cup 8 oz", "Paper cup 8 oz"], cups) == ["CUP-8", "CUP-8"]  # one item in two lines


def test_an_item_split_over_two_lines_is_added_up():
    assert codes(a_doc([("BEAN-ETH", "5", "620.00"), ("BEAN-ETH", "5", "620.00")])) == []
    assert codes(a_doc([("BEAN-ETH", "5", "620.00"), ("BEAN-ETH", "6", "620.00")])) == ["quantity_high"]


def test_all_lines_of_the_long_order_find_each_other():
    skus = [x[0] for x in DATA["orders"]["PO-1050"]["lines"]]
    for side in (0, 1):
        assert paired([DATA["items"][s][side] for s in skus], skus) == skus


# ---- letter and report ----
def test_letter_names_only_what_concerns_the_supplier():
    doc = a_doc([("BEAN-ETH", "10", "650.00"), GOODS[1]])
    findings, table = matching.check(
        doc, SUPPLIER, an_order(), [matching.Earlier(9, "x", "PO-1", D(doc["fields"]["total"]["value"]), True)], {}, {}
    )
    doc |= {
        "findings": [*findings, {"code": "over_clerk_limit", "limit": "1", "invoice": "2"}],
        "supplier": SUPPLIER,
        "lines": [x | t for x, t in zip(doc["lines"], table, strict=True)],
    }
    subject, body = texts.letter(doc)
    assert "DR-1" in subject and "650.00" in body and "620.00" in body and "limit" not in body and body.count("\n- ") == 1
    for x in doc["lines"]:
        x["item"]["value"] = "بن إثيوبي"
    assert "متفق" not in texts.letter(doc)[1] and "سعر الوحدة في الفاتورة 650.00" in texts.letter(doc)[1]


def test_every_difference_has_a_name():
    import re

    used = set(re.findall(r'add\(\s*"(\w+)"', (ROOT / "mizan/matching.py").read_text())) | {"unreadable"}
    page = (ROOT / "mizan/static/words.js").read_text()
    assert used == texts.FINDING.keys() and all(f"{c}: [" in page for c in used)


def test_overlap_of_price_and_quantity_is_counted_once():
    # 10 ordered and received at 5.00. Invoiced 12 at 6.00: 72 instead of 50.
    f = matching.check(a_doc([("BEAN-ETH", "12", "6.00")]), SUPPLIER, an_order([("BEAN-ETH", "10", "5.00")]), [], {}, {})[0]
    assert {x["code"] for x in f} == {"price_high", "quantity_high"} and report._above([], f) == D("22.00")


def test_week_starts_on_sunday():
    assert report.week_of(date(2026, 12, 6)) == date(2026, 12, 6) and report.week_of(date(2026, 12, 12)) == date(2026, 12, 6)
    assert (
        report.due(datetime(2026, 12, 13, 7, 59)) is None
        and report.due(datetime(2026, 12, 13, 8)) == date(2026, 12, 6)
        and report.due(datetime(2026, 12, 15, 1)) == date(2026, 12, 6)
    )


def test_a_mark_beside_the_right_figure_is_repaired_only_with_proof():
    found, words, marks, answer = odd()
    answer["lines"][0] |= {"quantity": marks["PO-1048"], "price": marks["210.00"]}
    done = pointer.fill(found, words, answer, set())
    assert [x["quantity"].value for x in done["lines"]] == ["120", "10"]
    found, words, marks, answer = odd()
    answer["lines"] = [{"quantity": marks["PO-1048"], "price": marks["18.00"], "amount": marks["2,160.00"]}]
    assert pointer.fill(found, words, answer, set())["lines"] == []  # the other line is missing, so the sum is wrong

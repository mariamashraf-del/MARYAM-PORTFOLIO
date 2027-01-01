"""The whole system: page, database, two workers, mail server, ordering system, sheet. Every test uses its own orders."""

import itertools
import os
import random
import smtplib
import time
from concurrent.futures import ThreadPoolExecutor
from email.message import EmailMessage

import httpx
import psycopg
import pytest
from psycopg.rows import dict_row

from .paper import invoice, pdf

API, SIM = os.environ.get("API", ""), os.environ.get("SIM", "")
pytestmark = pytest.mark.skipif(not API, reason="needs the running system")
BEANS = [("Ethiopia Sidamo beans", 10, 62000), ("Brazil Santos beans", 12, 48000)]
RECORD, OTHER = "EG890000990001000000201554318", "EG850000098007000055512340001"
numbers = itertools.count(random.randrange(10**7, 10**8))


def control(**kw):
    httpx.post(f"{SIM}/control", json=kw).raise_for_status()


def sql(query, *args, url="OWNER_DATABASE_URL"):
    with psycopg.connect(os.environ[url], row_factory=dict_row, autocommit=True) as c:
        cur = c.execute(query, args)
        return cur.fetchall() if cur.description else []


def until(check, seconds=25):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if got := check():
            return got
        time.sleep(0.2)
    raise AssertionError("waited too long")


def person(login):
    c = httpx.Client(base_url=API, timeout=20)
    c.post("/api/login", json={"login": login, "password": os.environ["DESK_PASSWORD"]}).raise_for_status()
    return c


@pytest.fixture(scope="module")
def hana():
    return person("hana")


@pytest.fixture(scope="module")
def tarek():
    return person("tarek")


@pytest.fixture(autouse=True)
def all_up():
    yield
    control(down=[], script=None)


def order(lines=(("BEAN-ETH", 10, "620.00"), ("BEAN-BRA", 12, "480.00")), received=None):
    no = f"PO-{next(numbers)}"
    control(orders={no: {"supplier": "S1", "ordered": "2026-12-01", "lines": lines, "received": received or [x[1] for x in lines]}})
    return no


def number():
    return f"DR-{next(numbers)}"


def upload(c, file, name="invoice.pdf"):
    return c.post("/api/upload", content=file, headers={"X-Name": name}).raise_for_status().json()["id"]


def one(c, document):
    return c.get(f"/api/documents/{document}").raise_for_status().json()


def settled(c, document):
    return until(lambda: (d := one(c, document))["status"] not in ("new", "read") and d)


def codes(d):
    return [x["code"] for x in d["findings"]]


def post(c, d, path, **body):
    return c.post(f"/api/documents/{d['id']}/{path}", json={"version": d["version"]} | body)


def rows(document):
    return [r for r in httpx.get(f"{SIM}/state").json()["sheet"].get("Approved", [])[1:] if r[0] == document]


def mail(*files, sender="billing@delta-roasters.example", subject="Invoice"):
    m = EmailMessage()
    m["From"], m["To"], m["Subject"], m["Message-ID"] = sender, os.environ["MAIL_ADDRESS"], subject, f"<{next(numbers)}@test.example>"
    m.set_content("Hello")
    for name, data in files:
        m.add_attachment(data, maintype="application", subtype="pdf", filename=name)
    with smtplib.SMTP(os.environ["SMTP_HOST"], int(os.environ["SMTP_PORT"])) as s:
        s.send_message(m)
    return m


def by_subject(subject):
    return sql("select id from documents where subject = %s order by id", subject)


def test_from_mail_to_sheet(hana):
    no, subject = number(), f"Invoice {next(numbers)}"
    mail(("a.pdf", invoice(no, order(), BEANS)), subject=subject)
    d = settled(hana, until(lambda: by_subject(subject))[0]["id"])
    assert (d["status"], codes(d), d["fields"]["number"]["value"], d["total"], d["decided_name"]) == ("approved", [], no, "13634.40", None)
    row = until(lambda: rows(d["id"]))[0]
    assert row[1] == no and row[7] == "13634.40" and row[8] == RECORD and row[9] == "Mizan"


def test_wrong_price_goes_back_and_the_correction_replaces_it(hana):
    no, po = number(), order()
    d = settled(hana, upload(hana, invoice(no, po, [("Ethiopia Sidamo beans", 10, 65000), BEANS[1]])))
    assert d["status"] == "needs_person" and codes(d) == ["price_high"]
    assert post(hana, d, "approve").json()["detail"] == "reason_needed"
    letter = hana.get(f"/api/documents/{d['id']}/letter").json()
    assert letter["to"] == "billing@delta-roasters.example" and "650.00" in letter["body"]
    post(hana, d, "ask", subject=letter["subject"], body=letter["body"]).raise_for_status()
    assert one(hana, d["id"])["status"] == "returned"
    got = until(lambda: [m for m in httpx.get(f"{SIM}/letters", timeout=20).json() if no in m["subject"]])
    assert len(got) == 1 and got[0]["to"] == letter["to"] and "650.00" in got[0]["body"]
    new = settled(hana, upload(hana, invoice(no, po, BEANS)))
    assert (new["status"], new["replaces"], one(hana, d["id"])["replaced_by"]) == ("approved", d["id"], new["id"])


def test_copies_at_the_same_moment_are_never_both_approved(hana):
    no, po = number(), order()
    with ThreadPoolExecutor(4) as pool:
        ids = list(pool.map(lambda n: upload(hana, invoice(no, po, BEANS, note=f"copy {n}")), range(4)))
    found = [settled(hana, i) for i in ids]
    assert sum(d["status"] == "approved" for d in found) <= 1 and sum("duplicate" in codes(d) for d in found) >= 3


def test_the_same_order_is_not_invoiced_twice(hana):
    po = order()
    with ThreadPoolExecutor(2) as pool:
        ids = list(pool.map(lambda _: upload(hana, invoice(number(), po, BEANS[:1])), range(2)))
    found = [settled(hana, i) for i in ids]
    assert sorted(d["status"] for d in found) == ["approved", "needs_person"]
    stopped = next(d for d in found if d["status"] == "needs_person")
    assert set(codes(stopped)) == {"maybe_duplicate", "quantity_high"}
    left = settled(hana, upload(hana, invoice(number(), po, BEANS[1:])))  # the other half of the order is fine
    assert left["status"] == "approved"


def test_two_people_approve_the_last_pieces(hana, tarek):
    """Both invoices were fine when the pages were opened. Only one can be approved."""
    po = order([("BEAN-BRA", 100, "480.00")])
    found = [settled(hana, upload(hana, invoice(number(), po, [("Brazil Santos beans", n, 48000)]))) for n in (60, 70)]
    assert [codes(d) for d in found] == [["over_auto_limit"], ["over_auto_limit"]]
    with ThreadPoolExecutor(2) as pool:
        answers = list(pool.map(lambda x: post(x[0], x[1], "approve"), zip((hana, tarek), found, strict=True)))
    assert (
        sorted(a.status_code for a in answers) == [200, 409]
        and next(a for a in answers if a.status_code == 409).json()["detail"] == "changed"
    )
    loser = next(d for d, a in zip(found, answers, strict=True) if a.status_code == 409)
    now = one(hana, loser["id"])
    assert now["status"] == "needs_person" and "quantity_high" in codes(now)


def test_new_bank_account(hana, tarek):
    d = settled(hana, upload(hana, invoice(number(), order(), BEANS, iban=OTHER)))
    assert codes(d) == ["bank_changed"] and d["need"] == "manager"
    assert post(hana, d, "approve", reason="it is fine", called=True).json()["detail"] == "manager_only"
    assert post(tarek, d, "approve", reason="it is fine").json()["detail"] == "call_needed"
    post(tarek, d, "approve", reason="Confirmed by phone", called=True).raise_for_status()
    row = until(lambda: rows(d["id"]))[0]
    assert row[8] == RECORD and OTHER not in str(row) and "Bank account" in row[11]


def test_paid_once(hana, tarek):
    no, po = number(), order()
    assert settled(hana, upload(hana, invoice(no, po, BEANS)))["status"] == "approved"
    d = settled(hana, upload(hana, invoice(no.replace("-", " "), po, BEANS)))
    assert "duplicate" in codes(d) and post(tarek, d, "approve", reason="please", called=True).json()["detail"] == "paid_twice"
    with pytest.raises(psycopg.errors.UniqueViolation):  # even if the code were wrong
        sql("update documents set status = 'approved' where id = %s", d["id"])


def test_ordering_system_down(hana):
    control(down=["erp"])
    document = upload(hana, invoice(number(), order(), BEANS))
    until(lambda: sql("select 1 from documents where id = %s and status = 'read' and problem like 'ordering%%'", document))
    time.sleep(1)
    assert one(hana, document)["status"] == "read"
    control(down=[])
    assert settled(hana, document)["status"] == "approved"


def test_sheet_down(hana):
    control(down=["sheet"])
    d = settled(hana, upload(hana, invoice(number(), order(), BEANS)))
    until(lambda: sql("select 1 from sheet_rows where key = %s and problem is not null", str(d["id"])))
    assert rows(d["id"]) == []
    control(down=[])
    until(lambda: rows(d["id"]))
    sql("update sheet_rows set sent_at = null, run_at = now() where key = %s", str(d["id"]))  # as after a crash
    until(lambda: sql("select 1 from sheet_rows where key = %s and sent_at is not null", str(d["id"])))
    assert len(rows(d["id"])) == 1


def test_without_ai_a_person_clicks_on_the_numbers(hana):
    control(down=["ai"])
    words = ("Our ref", "All the goodies", "The state's share", "We'd love to get")
    d = settled(hana, upload(hana, invoice(number(), order([("BEAN-BRA", 12, "480.00")]), BEANS[1:], words=words)))
    assert codes(d) == ["missing"] and post(hana, d, "approve", reason="whatever").json()["detail"] == "not_yet"
    marks = {}
    for w in d["words"]:
        marks.setdefault(w[2], w[0])

    def fix(name, text, line=None, **kw):
        post(hana, one(hana, d["id"]), "correct", name=name, line=line, **(kw or {"words": [marks[text]]})).raise_for_status()

    wanted = d["words"][[w[2] for w in d["words"]].index("ref") + 1][2]
    for name, text in (("number", wanted), ("net", "5,760.00"), ("tax", "806.40"), ("total", "6,566.40")):
        fix(name, text)
    fix("item", None, 0, typed="Brazil Santos beans")
    for name, text in (("quantity", "12"), ("price", "480.00"), ("amount", "5,760.00")):
        fix(name, text, 0)
    now = one(hana, d["id"])
    assert (codes(now), now["status"], now["edited"], now["fields"]["total"]) == (
        [],
        "needs_person",
        True,
        {"value": "6566.40", "words": [marks["6,566.40"]], "by": "person"},
    )
    post(hana, now, "approve").raise_for_status()
    assert until(lambda: rows(d["id"]))[0][9] == "hana"


def test_ai_that_points_wrong_is_not_believed(hana):
    control(script={"number": 5, "date": None, "net": 1, "tax": 2, "total": 3, "lines": [{"quantity": 1, "price": 2, "amount": 3}]})
    d = settled(hana, upload(hana, invoice(number(), order(), BEANS, words=("Our ref", "Goodies", "Share", "Please"))))
    assert d["status"] == "needs_person" and "missing" in codes(d) and d["total"] is None


def test_nonsense_typed_by_a_person(hana):
    d = settled(hana, upload(hana, invoice(number(), order(), BEANS, total=1)))
    assert codes(d) == ["total_sum"]
    for body in (
        {"name": "total", "typed": "a lot"},
        {"name": "total", "words": [99999]},
        {"name": "price", "line": 50, "typed": "5"},
        {"name": "iban", "typed": "EG00"},
        {"name": "date", "typed": "yesterday"},
    ):
        assert post(hana, d, "correct", **body).status_code == 409
    assert post(hana, d, "correct", name="status", typed="approved").status_code == 422
    assert one(hana, d["id"])["version"] == d["version"]


@pytest.mark.parametrize(
    "file, reason", [(b"%PDF-1.4 broken", "damaged"), (b"just text", "type"), (pdf([(50, 50, "x")], pages=13), "pages")]
)
def test_unreadable_files_reach_a_person(hana, file, reason):
    d = settled(hana, upload(hana, file + str(next(numbers)).encode()))
    assert d["status"] == "needs_person" and d["findings"] == [{"code": "unreadable", "reason": reason}] and d["need"] == "nobody"


def test_a_file_that_kills_the_reader(hana):
    """As if the worker had died three times while reading it."""
    document = upload(hana, invoice(number(), order(), BEANS))
    sql("update documents set status = 'new', tries = 3, run_at = now(), locked_until = null, findings = '[]' where id = %s", document)
    d = until(lambda: (x := settled(hana, document)) and x["findings"] and x)
    assert d["findings"][0]["reason"] == "gave_up"


def test_worker_dies_while_reading(hana):
    document = sql(
        "insert into documents (came_from, file_name, file, sha256, locked_until, tries) values ('upload', 'x.pdf', %s, %s, now() + interval '3 seconds', 1) returning id",
        invoice(number(), order(), BEANS),
        str(next(numbers)),
    )[0]["id"]
    time.sleep(1)
    assert one(hana, document)["status"] == "new"
    assert settled(hana, document)["status"] == "approved"


def test_same_file_again_is_not_read_again(hana):
    file, subject = invoice(number(), order(), BEANS), f"Twice {next(numbers)}"
    first = settled(hana, upload(hana, file))
    mail(("again.pdf", file), subject=subject)
    d = one(hana, until(lambda: by_subject(subject))[0]["id"])
    assert (d["status"], d["same_as"], d["pages"]) == ("same_file", first["id"], [])


def test_mail_with_two_invoices_and_one_without(hana):
    subject, empty = f"Two {next(numbers)}", f"Empty {next(numbers)}"
    mail(subject=empty)
    mail(("a.pdf", invoice(number(), order(), BEANS)), ("b.PDF", invoice(number(), order(), BEANS)), subject=subject)
    ids = until(lambda: len(r := by_subject(subject)) == 2 and r)
    assert all(settled(hana, r["id"])["status"] == "approved" for r in ids) and by_subject(empty) == []
    assert sql("select 1 from events where what = 'mail_without_invoice' and detail->>'subject' = %s", empty)


def test_another_sender_is_noticed(hana):
    subject = f"Sender {next(numbers)}"
    mail(("a.pdf", invoice(number(), order(), BEANS)), sender="Delta Roasters <billing@delta-roasters.evil.example>", subject=subject)
    assert codes(settled(hana, until(lambda: by_subject(subject))[0]["id"])) == ["other_sender"]


def test_mizan_remembers_what_a_supplier_calls_an_item(hana):
    name = f"Hausmischung {'abcdefghij'[next(numbers) % 10]}{next(numbers)}"
    d = settled(hana, upload(hana, invoice(number(), order([("BEAN-DEC", 5, "545.00")]), [(name, 5, 54500)])))
    assert codes(d) == ["not_ordered"]
    assert post(hana, d, "link", line=0, sku="CUP-8").status_code == 409  # not on this order
    post(hana, d, "link", line=0, sku="BEAN-DEC").raise_for_status()
    now = one(hana, d["id"])
    assert codes(now) == [] and now["status"] == "needs_person"  # a person touched it, a person approves it
    assert settled(hana, upload(hana, invoice(number(), order([("BEAN-DEC", 5, "545.00")]), [(name, 5, 54500)])))["status"] == "approved"


def test_reject_file_and_reopen(hana):
    d = settled(hana, upload(hana, invoice(number(), order(), BEANS, total=1)))
    assert post(hana, d, "close", status="rejected").json()["detail"] == "reason_needed"
    post(hana, d, "close", status="rejected", reason="Not ours").raise_for_status()
    assert post(hana, d, "approve", reason="again").json()["detail"] == "decided_already"
    hana.post(f"/api/documents/{d['id']}/reopen").raise_for_status()
    again = settled(hana, d["id"])
    assert again["status"] == "needs_person" and codes(again) == ["total_sum"]
    ok = settled(hana, upload(hana, invoice(number(), order(), BEANS)))
    assert hana.post(f"/api/documents/{ok['id']}/reopen").status_code == 409


def test_old_page(hana):
    d = settled(hana, upload(hana, invoice(number(), order(), BEANS, total=1)))
    post(hana, d, "correct", name="total", typed="13,634.40").raise_for_status()
    assert post(hana, d, "approve", reason="I saw the old page").json()["detail"] == "changed"


def test_doors(hana):
    nobody = httpx.Client(base_url=API)
    for path in ("/api/documents", "/api/documents/1", "/api/documents/1/file", "/api/documents/1/pages/0.png", "/api/report"):
        assert nobody.get(path).status_code == 401
    assert nobody.post("/api/upload", content=b"x").status_code == 401
    assert nobody.get("/api/documents", cookies={"mizan_staff": "1|99999999999|" + "0" * 64}).status_code == 401
    assert nobody.post("/api/login", json={"login": "hana", "password": "wrong"}).status_code == 401
    assert hana.post("/api/report", json={}, headers={"Origin": "https://evil.example"}).status_code == 403
    assert hana.post("/api/upload", content=b"x" * 10_000_001).status_code == 413
    assert hana.get("/api/documents/999999999").status_code == 404


def test_original_file_is_a_download(hana):
    file = invoice(number(), order(), BEANS)
    document = upload(hana, file, "%3Cscript%3E.html")
    r = hana.get(f"/api/documents/{document}/file")
    assert (
        r.content == file
        and r.headers["content-type"] == "application/octet-stream"
        and r.headers["content-disposition"].startswith("attachment")
        and "<" not in r.headers["content-disposition"]
    )
    assert r.headers["x-content-type-options"] == "nosniff"
    settled(hana, document)


def test_history_cannot_be_rewritten():
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        sql("update events set what = 'x'", url="DATABASE_URL")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        sql("delete from documents", url="DATABASE_URL")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        sql("update staff set role = 'manager'", url="DATABASE_URL")


def test_report(hana):
    before = hana.get("/api/report").json()
    settled(hana, upload(hana, invoice(number(), order(), BEANS)))
    d = settled(hana, upload(hana, invoice(number(), order(), [("Ethiopia Sidamo beans", 10, 65000), BEANS[1]])))
    now = hana.get("/api/report").json()
    assert (now["received"] - before["received"], now["auto"] - before["auto"], now["waiting"] - before["waiting"]) == (2, 1, 1)
    assert float(now["above_egp"]) - float(before["above_egp"]) == pytest.approx(300)
    for _ in range(2):
        hana.post("/api/report").raise_for_status()
    row = until(
        lambda: [r for r in httpx.get(f"{SIM}/state").json()["sheet"].get("Weekly", []) if r[0] == now["week"] and r[1] == now["received"]]
    )
    assert len(row) == 1 and row[0][10] == now["above_egp"]
    assert until(
        lambda: [
            m
            for m in httpx.get(f"{SIM}/letters", timeout=20).json()
            if now["week"] in m["subject"] and f"وصل: {now['received']}" in m["body"]
        ]
    )
    post(hana, d, "close", status="rejected", reason="test").raise_for_status()

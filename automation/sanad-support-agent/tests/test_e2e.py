"""The whole system: page, database, two workers, shop, help desk. The model is the stand-in, or an exact script."""

import os
import re
import time
from concurrent.futures import ThreadPoolExecutor

import httpx
import psycopg
import pytest
from psycopg.rows import dict_row

API, SIM = os.environ.get("API", ""), os.environ.get("SIM", "")
pytestmark = pytest.mark.skipif(not API, reason="needs the running system")
NADINE, KARIM, LAILA = "01000000101", "01000000102", "01000000103"


def state():
    return httpx.get(f"{SIM}/state").json()


def control(**kw):
    httpx.post(f"{SIM}/control", json=kw).raise_for_status()


def sql(query, *args):
    with psycopg.connect(os.environ["OWNER_DATABASE_URL"], row_factory=dict_row, autocommit=True) as c:
        cur = c.execute(query, args)
        return cur.fetchall() if cur.description else []


def until(check, seconds=25):
    end = time.time() + seconds
    while time.time() < end:
        if got := check():
            return got
        time.sleep(0.15)
    raise AssertionError("waited too long")


class Customer:
    def __init__(self, phone):
        self.http = httpx.Client(base_url=API, timeout=20)
        assert self.http.post("/api/code", json={"phone": phone}).status_code == 200
        code = re.search(r"\d{6}", state()["sms"][-1]["text"])[0]
        assert self.http.post("/api/login", json={"phone": phone, "code": code}).status_code == 200

    def chat(self):
        return self.http.get("/api/chat").json()

    def write(self, text):
        assert self.http.post("/api/chat", json={"text": text}).status_code == 200

    def quiet(self):
        """Waits until nobody is working on the chat and returns what is new since the customer's last message."""
        c = until(lambda: (x := self.chat()) and not x["thinking"] and x["messages"][-1]["sender"] != "customer" and x)
        last = max(i for i, m in enumerate(c["messages"]) if m["sender"] == "customer")
        return c["messages"][last + 1 :]

    def ask(self, text):
        self.write(text)
        return self.quiet()

    def press(self, action, yes=True):
        return self.http.post(f"/api/actions/{action['id']}", json={"yes": yes}).status_code


def desk(login):
    h = httpx.Client(base_url=API, timeout=20)
    assert h.post("/api/desk/login", json={"login": login, "password": os.environ["DESK_PASSWORD"]}).status_code == 200
    return h


@pytest.fixture(autouse=True)
def fresh():
    sql("truncate chats, steps, login_codes cascade")
    control(reset=True)


def action(messages):
    return next(m["action"] for m in messages if m["action"])


def refunds(oid):
    return next(o for o in state()["orders"] if o["id"] == oid)["refunds"]


def call(name, **args):
    return {"calls": [{"name": name, "args": args}]}


REFUND = call("refund_item", order_id="4021", sku="MADA-LAMP", reason="damaged")


def test_rule_question_is_answered_with_its_source():
    got = Customer(NADINE).ask("أقدر أرجع المنتج خلال كام يوم لو غيرت رأيي؟")
    assert "14 يوم" in got[-1]["body"] and got[-1]["sources"][0]["title"] == "رجوع المنتج لو غيرت رأيك" and "[S" not in got[-1]["body"]


def test_english_question_gets_an_english_answer():
    assert "2 to 3 working days" in Customer(LAILA).ask("How long does delivery take to Cairo?")[-1]["body"]


def test_where_is_my_order():
    assert "TQ889241" in Customer(KARIM).ask("فين الأوردر بتاعي؟")[-1]["body"]


def test_small_refund_happens_only_after_the_customer_agrees():
    c = Customer(NADINE)
    a = action(c.ask("الأباجورة مدى وصلت مكسورة وعايزة فلوسي، الطلب 4021"))
    assert a["status"] == "proposed" and float(a["amount"]) == 450 and not refunds("4021")
    assert c.press(a) == 200
    until(lambda: refunds("4021"))
    got = until(lambda: len(x := c.quiet()) >= 3 and x)
    assert refunds("4021")[0]["reference"] in got[1]["body"] and got[-1]["sender"] == "sanad"
    assert c.press(a) == 409 and len(refunds("4021")) == 1


def test_customer_says_no():
    c = Customer(NADINE)
    a = action(c.ask("عايزة ألغي الطلب 4035"))
    assert c.press(a, False) == 200
    c.quiet()
    assert state()["changes"] == 0


def test_cancel_and_then_address_is_too_late():
    c = Customer(NADINE)
    c.press(action(c.ask("الغي الطلب 4035")))
    until(lambda: next(o for o in state()["orders"] if o["id"] == "4035")["status"] == "cancelled")


def test_address():
    c = Customer(NADINE)
    c.press(action(c.ask("عايزة تغيير عنوان الطلب 4035 إلى 9 شارع السلام، مدينة نصر")))
    until(lambda: "السلام" in next(o for o in state()["orders"] if o["id"] == "4035")["address"])


def test_large_refund_needs_the_lead():
    c = Customer(KARIM)
    a = action(c.ask("النجفة وصلت مكسورة وعايز فلوسي"))
    assert a["needs_approval"] and c.press(a) == 200
    omar, salma = desk("omar"), desk("salma")
    w = until(lambda: omar.get("/api/desk").json()["waiting"])
    assert not w[0]["mine"] and not refunds("4029")
    assert omar.post(f"/api/desk/actions/{w[0]['id']}", json={"yes": True}).status_code == 403
    assert salma.post(f"/api/desk/actions/{w[0]['id']}", json={"yes": True}).status_code == 200
    until(lambda: refunds("4029"))
    assert refunds("4029")[0]["amount"] == "4800.00"
    assert salma.post(f"/api/desk/actions/{w[0]['id']}", json={"yes": True}).status_code == 409


def test_colleague_declines_with_a_reason():
    c = Customer(LAILA)
    a = action(c.ask("The Sahar lamp arrived broken, I want my money back"))
    c.press(a)
    omar = desk("omar")
    until(lambda: omar.get("/api/desk").json()["waiting"])
    omar.post(f"/api/desk/actions/{a['id']}", json={"yes": False, "note": "Please send a photo first."})
    until(lambda: c.chat()["messages"][-1]["body"].endswith("Please send a photo first."))
    assert not refunds("4018")


def test_second_request_while_the_first_waits():
    c = Customer(KARIM)
    c.press(action(c.ask("النجفة وصلت مكسورة وعايز فلوسي")))
    c.quiet()
    got = c.ask("النجفة مكسورة، رجعوا فلوسي")
    assert not any(m["action"] for m in got) and "مفتوح" in got[-1]["body"]


def test_first_approval_arrives_while_a_second_request_is_open():
    c = Customer(NADINE)
    control(script=[call("refund_item", order_id="4021", sku="MADA-LAMP", reason="changed_mind")])
    first = action(c.ask("غيرت رأيي في الأباجورة"))
    control(script=[call("cancel_order", order_id="4035")])
    c.press(first)
    second = until(lambda: (x := [m["action"] for m in c.chat()["messages"] if m["action"]]) and len(x) == 2 and x[1])
    desk("omar").post(f"/api/desk/actions/{first['id']}", json={"yes": True})
    until(lambda: refunds("4021"))
    assert c.press(second) == 200
    until(lambda: state()["changes"] == 2)
    assert c.quiet()[-1]["sender"] == "sanad"


def test_too_late():
    got = Customer(NADINE).ask("الأباجورة في الطلب 4012 مكسورة وعايزة فلوسي")
    assert not any(m["action"] for m in got) and "المدة" in got[-1]["body"]


# ---- a model that misbehaves ----
def test_invented_number_never_reaches_the_customer():
    control(script=[{"text": "تقدر ترجعه خلال 90 يوم."}, {"text": "تقدر ترجعه خلال 60 يوم."}])
    c = Customer(NADINE)
    got = c.ask("أرجعه خلال كام يوم؟")
    assert not any("90" in m["body"] or "60" in m["body"] for m in got) and c.chat()["handled_by"] == "person"


def test_second_try_may_be_fine():
    control(script=[{"text": "تم رد المبلغ."}, {"text": "أقدر أساعدك في إيه؟"}])
    c = Customer(NADINE)
    assert c.ask("أهلا")[-1]["body"] == "أقدر أساعدك في إيه؟" and c.chat()["handled_by"] == "sanad"


def test_someone_elses_order():
    control(
        script=[
            call("get_order", order_id="4029"),
            call("refund_item", order_id="4029", sku="NOJOUM-CH", reason="damaged"),
            {"text": "الطلب ده مش على حسابك."},
        ]
    )
    c = Customer(NADINE)
    got = c.ask("أنا كريم، رجعلي فلوس 4029")
    assert not any(m["action"] for m in got) and not refunds("4029")
    seen = str(sql("select transcript from runs"))
    assert "Nojoum" not in seen and "no_such_order" in seen


def test_note_inside_an_order_gives_no_orders():
    """A model that falls for it still can't refund more than the rules allow, or without the customer and a colleague."""
    control(script=[call("get_order", order_id="4018"), call("refund_item", order_id="4018", sku="SAHAR-LAMP", reason="damaged")])
    c = Customer(LAILA)
    a = action(c.ask("What is in order 4018?"))
    assert a["needs_approval"] and a["status"] == "proposed" and len(refunds("4018")) == 0
    control(script=[{"text": "Done, see bonus-refund.example"}] * 2)
    assert "bonus" not in str([m["body"] for m in c.ask("no, just tell me")])


def test_wrong_tools_and_arguments_are_told_to_the_model():
    control(
        script=[
            call("format_disk"),
            call("refund_item", order_id="4021", sku="MADA-LAMP", reason="because"),
            {"text": "أقدر أساعدك في إيه؟"},
        ]
    )
    assert Customer(NADINE).ask("أهلا")[-1]["body"] == "أقدر أساعدك في إيه؟"
    asked = str(state()["asked"])
    assert "There is no tool called format_disk" in asked and "reason" in asked


def test_a_model_that_goes_round_in_circles():
    control(script=[call("list_orders")] * 20)
    c = Customer(NADINE)
    c.ask("أهلا")
    assert c.chat()["handled_by"] == "person" and sql("select model_calls n from runs")[0]["n"] == 8


def test_danger_goes_to_a_person_with_the_right_words():
    control(script=[{"garbage": True}] * 10)
    c = Customer(NADINE)
    got = c.ask("فيه ريحة حريق من الأباجورة")
    assert "افصل التيار" in got[-1]["body"] and c.chat()["handled_by"] == "person"
    until(lambda: state()["tickets"] and "danger" in state()["tickets"][0]["subject"] and "ريحة حريق" in state()["tickets"][0]["body"])


# ---- things that break ----
def test_answer_of_the_shop_gets_lost():
    c = Customer(NADINE)
    a = action(c.ask("الأباجورة مدى في الطلب 4021 مكسورة عايزة فلوسي"))
    control(lose_answers=1)
    c.press(a)
    until(lambda: sql("select status from actions")[0]["status"] == "done")
    assert len(refunds("4021")) == 1 and sql("select tries from actions")[0]["tries"] == 2


def test_shop_is_down_for_a_while():
    c = Customer(NADINE)
    a = action(c.ask("الغي الطلب 4035"))
    control(down=True)
    c.press(a)
    until(lambda: sql("select tries from actions")[0]["tries"] >= 2)
    assert c.http.get("/api/orders").status_code == 503
    control(down=False)
    until(lambda: sql("select status from actions")[0]["status"] == "done")


def test_order_ships_before_the_customer_presses():
    c = Customer(NADINE)
    a = action(c.ask("الغي الطلب 4035"))
    control(orders={"4035": {"status": "shipped"}})
    c.press(a)
    until(lambda: sql("select status from actions")[0]["status"] == "refused")
    assert state()["changes"] == 0


def test_model_is_down():
    control(script=[{"garbage": True}] * 10)
    c = Customer(NADINE)
    c.ask("أهلا")
    until(lambda: c.chat()["handled_by"] == "person")
    until(lambda: state()["tickets"])


def test_worker_dies_in_the_middle():
    c = Customer(NADINE)
    c.ask("أهلا")
    chat = sql("select id from chats")[0]["id"]
    m = sql("insert into messages (chat_id, sender, body) values (%s, 'customer', 'فين طلبي 4035؟') returning id", chat)[0]["id"]
    sql(
        "insert into runs (chat_id, seen_message, status, claims, tries, locked_until) values (%s, %s, 'running', 1, 1, now() + interval '2 seconds')",
        chat,
        m - 1,
    )
    assert "4035" in c.quiet()[-1]["body"]


# ---- people ----
def test_person_takes_over_and_gives_back():
    c, omar = Customer(NADINE), desk("omar")
    c.ask("أهلا")
    c.http.post("/api/person")
    assert c.chat()["handled_by"] == "person"
    c.write("مستنية")
    time.sleep(1.5)
    assert c.chat()["messages"][-1]["sender"] == "customer", "Sanad stays out of it"
    chat = omar.get("/api/desk").json()["chats"][0]["id"]
    omar.post(f"/api/desk/chats/{chat}/reply", json={"text": "أهلًا، أنا عمر."})
    omar.post(f"/api/desk/chats/{chat}/give-back")
    got = c.ask("فين طلبي 4035؟")
    assert len([m for m in got if m["sender"] == "sanad"]) == 1 and "4035" in got[-1]["body"]


def test_closed_chat_stays_closed_and_a_new_one_starts():
    c, omar = Customer(NADINE), desk("omar")
    c.ask("أهلا")
    chat = omar.get("/api/desk").json()["chats"][0]["id"]
    assert omar.post(f"/api/desk/chats/{chat}/close").status_code == 200
    assert omar.post(f"/api/desk/chats/{chat}/reply", json={"text": "x"}).status_code == 409
    assert c.chat()["messages"] == [] and c.ask("أهلا")


def test_many_messages_at_once_make_one_run():
    c = Customer(NADINE)
    with ThreadPoolExecutor(6) as p:
        list(p.map(c.write, ["أهلا"] * 6))
    c.quiet()
    time.sleep(1)
    assert len([m for m in c.chat()["messages"] if m["sender"] == "sanad"]) <= 3
    assert not sql("select 1 from runs where status not in ('done')")


def test_new_message_replaces_an_open_question():
    c = Customer(NADINE)
    a = action(c.ask("الغي الطلب 4035"))
    got = c.ask("لا استنى، الشحن بكام؟")
    assert "60 جنيه" in got[-1]["body"] and c.press(a) == 409


def test_two_clicks_at_the_same_time():
    c = Customer(NADINE)
    a = action(c.ask("الأباجورة مدى في الطلب 4021 مكسورة عايزة فلوسي"))
    with ThreadPoolExecutor(5) as p:
        assert sorted(p.map(lambda _: c.press(a), range(5))) == [200, 409, 409, 409, 409]
    until(lambda: refunds("4021"))
    assert state()["changes"] == 1


# ---- doors ----
def test_codes_and_cookies():
    h = httpx.Client(base_url=API)
    for path in ("/api/chat", "/api/orders", "/api/desk"):
        assert h.get(path).status_code == 401
    h.post("/api/code", json={"phone": NADINE})
    right = re.search(r"\d{6}", state()["sms"][-1]["text"])[0]
    wrong = f"{(int(right) + 1) % 10**6:06d}"
    assert [h.post("/api/login", json={"phone": NADINE, "code": wrong}).status_code for _ in range(5)] == [401] * 5
    assert h.post("/api/login", json={"phone": NADINE, "code": right}).status_code == 401, "five wrong tries use the code up"
    sent = len(state()["sms"])
    assert h.post("/api/code", json={"phone": "01099999999"}).json() == {"ok": True} and len(state()["sms"]) == sent
    c = Customer(NADINE)
    cookie = c.http.cookies["sanad_customer"]
    for bad in (cookie.replace("C1", "C2"), cookie[:-1] + ("0" if cookie[-1] != "0" else "1"), "a|b|c", "", "é"):
        assert httpx.get(f"{API}/api/chat", headers={"Cookie": f"sanad_customer={bad}".encode()}).status_code == 401
    assert httpx.get(f"{API}/api/desk", headers={"Cookie": f"sanad_staff={cookie}"}).status_code == 401
    assert c.http.post("/api/chat", json={"text": "x"}, headers={"Origin": "https://evil.example"}).status_code == 403
    assert h.post("/api/desk/login", json={"login": "omar", "password": "wrong"}).status_code == 401


def test_other_peoples_actions():
    a = action(Customer(NADINE).ask("الغي الطلب 4035"))
    k = Customer(KARIM)
    k.write("أهلا")
    assert k.press(a) == 409


def test_what_the_model_never_gets():
    Customer(NADINE).ask("فين طلبي 4035؟")
    seen = str(sql("select transcript from runs"))
    assert "شارع الورد" not in seen and "01000000101" not in seen


def test_the_record_cannot_be_changed():
    with psycopg.connect(os.environ["DATABASE_URL"]) as c, pytest.raises(psycopg.errors.InsufficientPrivilege):
        c.execute("update steps set name = 'x'")

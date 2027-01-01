"""Whole conversations through the running system: signed webhooks, two workers, simulated WhatsApp."""

import hashlib
import hmac
import json
import os
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from itertools import count

import httpx
import psycopg
import pytest
from psycopg.rows import dict_row
from psycopg.types.range import TimestamptzRange

from makan import config

API, SIM, OWNER = os.environ.get("API"), os.environ.get("SIM"), os.environ.get("OWNER_DATABASE_URL")
pytestmark = pytest.mark.skipif(not API, reason="needs the running demo: docker compose run --rm tests")
numbers = count(int(time.time()) % 10**7 * 100)


def until(check, seconds=25):
    end = time.time() + seconds
    while time.time() < end:
        if got := check():
            return got
        time.sleep(0.15)
    raise AssertionError("This did not happen in time")


@pytest.fixture(scope="module")
def office():
    with httpx.Client(base_url=API, timeout=15) as c:
        assert c.get("/api/day?date=2027-01-01").status_code == 401
        assert c.post("/api/login", json={"name": "Test", "password": "wrong"}).status_code == 403
        assert c.post("/api/login", json={"name": "Test", "password": os.environ["OFFICE_PASSWORD"]}).status_code == 200
        yield c


@pytest.fixture
def world(office):
    faults()
    yield World(office)
    faults()


def faults(**f):
    assert httpx.post(f"{SIM}/api/faults", json=f).status_code == 200


class World:
    """A doctor with a service of their own, so the demo's own list is never touched."""

    def __init__(self, office):
        self.office = office
        self.doctor = self.sql("insert into clinicians (name_ar, name_en) values ('د. تجربة', 'Dr Test') returning id")[0]["id"]
        self.service = self.sql("insert into services (name_ar, name_en, minutes) values ('تجربة', 'Test', 30) returning id")[0]["id"]
        self.sql("insert into clinician_services values (%s, %s)", self.doctor, self.service)
        self.now = datetime.now(config.ZONE)

    def sql(self, q, *args):
        with psycopg.connect(OWNER, row_factory=dict_row) as c:
            cur = c.execute(q, args)
            return cur.fetchall() if cur.description else None

    def book(self, hours=3, phone=None):
        phone = phone or self.phone()
        at = self.now + timedelta(hours=hours)
        p = self.sql(
            "insert into patients (name, phone) values ('سارة تجربة', %s) on conflict (phone) do update set name = excluded.name returning id",
            phone,
        )[0]["id"]
        return self.sql(
            "insert into appointments (clinician_id, patient_id, service_id, during) values (%s, %s, %s, %s) returning id",
            self.doctor,
            p,
            self.service,
            TimestamptzRange(at, at + timedelta(minutes=30)),
        )[0]["id"]

    def phone(self):
        return f"+20110{next(numbers) % 10**7:07}"

    def wait(self, **v):
        phone = self.phone()
        r = self.office.post(
            "/api/waiting", json={"name": "منى تجربة", "phone": phone, "service_id": self.service, "notice_minutes": 0, "agreed": True} | v
        )
        assert r.status_code == 201, r.text
        return phone

    def cancel(self, appointment):
        r = self.office.post(f"/api/appointments/{appointment}/cancel")
        assert r.status_code == 200, r.text
        return r.json()["opening"]

    def opening(self, id):
        return self.office.get(f"/api/openings/{id}").json()

    def becomes(self, id, status, seconds=25):
        return until(lambda: (o := self.opening(id))["status"] == status and o, seconds)

    def alert(self, kind, name=None):
        return until(
            lambda: next(
                (
                    a
                    for a in self.office.get("/api/day?date=2027-01-01").json()["alerts"]
                    if a["kind"] == kind and (name is None or a["detail"] == name)
                ),
                None,
            )
        )

    def chat(self, phone):
        rows = self.sql("select m.* from messages m join patients p on p.id = m.patient_id where p.phone = %s order by m.id", phone)
        return [m for m in rows if m["direction"] == "out" and m["status"] in ("sent", "delivered", "read")]

    def got(self, phone, key, seconds=25):
        return until(lambda: next((m for m in self.chat(phone) if m["key"] == key), None), seconds)


def say(phone, text=None, **v):
    r = httpx.post(f"{SIM}/api/reply", json={"phone": phone, "text": text, **v}, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()["status"]


def tap(phone, offer, what="yes", **v):
    return say(phone, button=f"{what}:{offer['offer_id']}", **v)


def test_from_cancellation_to_a_new_booking(world):
    first, second = world.wait(), world.wait()
    o = world.cancel(world.book())
    offer = world.got(first, "offer")
    world.got(second, "offer")
    assert "د. تجربة" in offer["body"] and "تجربة" in offer["body"]
    tap(first, offer)
    done = world.becomes(o, "filled")
    assert done["winner"] == "منى تجربة"
    world.got(first, "won")
    world.got(second, "gone")
    assert [e["what"] for e in done["events"] if e["what"] in ("freed", "said_yes", "filled")] == ["freed", "said_yes", "filled"]


def test_four_people_tap_yes_in_the_same_second(world):
    phones = [world.wait() for _ in range(4)]
    o = world.cancel(world.book(hours=2))
    offers = [world.got(p, "offer") for p in phones]
    with ThreadPoolExecutor(8) as ex:  # and WhatsApp delivers every tap twice
        list(ex.map(lambda x: tap(*x, repeat=2), zip(phones, offers, strict=True)))
    world.becomes(o, "filled")
    until(lambda: sum(len([m for m in world.chat(p) if m["key"] in ("won", "gone")]) for p in phones) == 4)
    time.sleep(1)
    keys = [[m["key"] for m in world.chat(p)] for p in phones]
    assert sum("won" in k for k in keys) == 1
    assert sorted(len(k) for k in keys) == [2, 2, 2, 2], "one offer and one answer each, nothing twice"


def test_no_answer_and_then_the_next_round(world):
    early = [world.wait() for _ in range(6)]
    o = world.cancel(world.book(hours=1.2))  # six people, five minutes: ten seconds in the demo
    late = world.wait()
    for p in early:
        world.got(p, "offer")
    tap(late, world.got(late, "offer", 30))
    done = world.becomes(o, "filled")
    assert done["round"] == 2
    assert {f["status"] for f in done["offers"] if f["round"] == 1} == {"expired"}


def test_written_answers(world):
    a, b = world.wait(), world.wait()
    o = world.cancel(world.book())
    world.got(a, "offer")
    world.got(b, "offer")
    say(a, "لا للأسف مش هينفع")
    world.got(a, "declined")
    say(b, "هشوف وارد عليكم")
    world.got(b, "tap")
    say(b, "تمام احجزلي")
    assert world.becomes(o, "filled")
    world.got(b, "won")


def test_an_eager_model_cannot_book(world):
    faults(reader="yes_to_all")
    p = world.wait()
    o = world.cancel(world.book())
    world.got(p, "offer")
    say(p, "هو الدكتور شاطر؟")
    world.got(p, "tap")
    assert world.opening(o)["status"] == "open"


@pytest.mark.parametrize("fault", ["down", "nonsense"])
def test_without_ai_the_buttons_still_work(world, fault):
    faults(reader=fault)
    p = world.wait()
    o = world.cancel(world.book())
    offer = world.got(p, "offer")
    say(p, f"تمام {fault}")
    world.got(p, "tap")
    world.alert("unread", f"تمام {fault}")
    tap(p, offer)
    world.becomes(o, "filled")


def test_an_emergency_is_answered_even_without_ai(world):
    faults(reader="down")
    p = world.wait()
    world.cancel(world.book())
    world.got(p, "offer")
    say(p, "عندي ألم في الصدر")
    assert "123" in world.got(p, "medical")["body"]
    world.alert("medical", "عندي ألم في الصدر")


def test_whatsapp_down_for_a_moment(world):
    faults(whatsapp="down")
    p = world.wait()
    o = world.cancel(world.book())
    until(
        lambda: world.sql(
            "select 1 from messages m join offers f on f.id = m.offer_id where f.opening_id = %s and m.attempts >= 1 and m.error is not null",
            o,
        )
    )
    faults()
    tap(p, world.got(p, "offer"))
    world.becomes(o, "filled")


def test_a_number_without_whatsapp_does_not_hold_up_the_others(world):
    faults(whatsapp="lost")
    [world.wait() for _ in range(3)]
    o = world.cancel(world.book(hours=5))
    until(lambda: {f["status"] for f in world.opening(o)["offers"]} == {"undelivered"})
    faults()
    p = world.wait()
    done = until(lambda: (x := world.opening(o))["status"] != "open" or len(x["offers"]) == 4)
    assert done and (world.opening(o)["status"] == "unfilled" or world.got(p, "offer"))


def test_a_patient_cancels_by_message(world):
    gives, takes = world.wait(), None
    o1 = world.cancel(world.book(hours=4))
    tap(gives, world.got(gives, "offer"))
    world.becomes(o1, "filled")
    takes = world.wait()
    say(gives, "معلش عايزة الغي معادي")
    ask = world.got(gives, "ask_cancel")
    assert world.sql("select status from appointments where id = %s", ask["vals"]["appointment"])[0]["status"] == "booked", (
        "nothing is cancelled before the button"
    )
    say(gives, button=f"cancel:{ask['vals']['appointment']}")
    world.got(gives, "cancelled")
    tap(takes, world.got(takes, "offer"))
    world.got(takes, "won")


def test_leaving_the_list(world):
    p = world.wait()
    world.cancel(world.book())
    world.got(p, "offer")
    say(p, "شيلوني من القايمة")
    world.got(p, "left")
    assert not world.sql("select 1 from waiting w join patients p on p.id = w.patient_id where p.phone = %s and w.status = 'waiting'", p)
    world.cancel(world.book(hours=6))
    time.sleep(2)
    assert [m["key"] for m in world.chat(p)] == ["offer", "left"]


def test_nobody_on_the_list(world):
    o = world.cancel(world.book())
    assert world.becomes(o, "unfilled")["reason"] == "nobody_left"


def test_the_reception_gives_it_by_phone(world):
    a = world.wait(urgent=True)
    world.got_offer = None
    o = world.cancel(world.book())
    world.got(a, "offer")
    other = world.office.post(
        "/api/waiting", json={"name": "على التليفون", "phone": world.phone(), "service_id": world.service, "agreed": True}
    ).json()["id"]
    assert world.office.post(f"/api/openings/{o}/give", json={"waiting_id": other}).status_code == 200
    world.got(a, "gone")
    assert world.office.post(f"/api/openings/{o}/give", json={"waiting_id": other}).status_code == 409


def test_the_clinic_system_can_cancel(world):
    a = world.book()
    body = json.dumps({"event": "cancelled", "appointment_id": a}).encode()

    def call(stamp, secret=os.environ["CLINIC_SECRET"]):
        mark = "sha256=" + hmac.new(secret.encode(), f"{stamp}.".encode() + body, hashlib.sha256).hexdigest()
        return httpx.post(f"{API}/hooks/clinic", content=body, headers={"X-Timestamp": str(stamp), "X-Clinic-Signature": mark})

    assert call(int(time.time()), "wrong").status_code == 401
    assert call(int(time.time()) - 900).status_code == 401, "an old call can't be replayed"
    assert call(int(time.time())).json()["opening"]
    assert call(int(time.time())).json()["opening"] is None, "twice opens nothing new"


def test_closed_doors(world):
    assert httpx.post(f"{API}/hooks/whatsapp", content=b"{}", headers={"X-Hub-Signature-256": "sha256=0"}).status_code == 401
    assert world.office.post("/api/alerts/1/done", headers={"Origin": "https://evil.example"}).status_code == 403
    assert httpx.get(f"{API}/calendar/{world.doctor}.ics?key=wrong").status_code == 403
    world.book()
    feed = httpx.get(f"{API}/calendar/{world.doctor}.ics?key={os.environ['CALENDAR_KEY']}")
    assert feed.status_code == 200 and "BEGIN:VEVENT" in feed.text and "سارة" not in feed.text
    for bad in ({"phone": "123"}, {"agreed": False}, {"from_time": "15:00", "to_time": "10:00"}, {"name": " "}):
        assert (
            world.office.post(
                "/api/waiting", json={"name": "x", "phone": "01012345678", "service_id": world.service, "agreed": True} | bad
            ).status_code
            == 422
        ), bad

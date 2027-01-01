"""The promises that matter, tested against a real PostgreSQL with many answers at once."""

import os
import random
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import psycopg
import pytest
from psycopg.rows import dict_row
from psycopg.types.range import TimestamptzRange

from makan import booking, config, talk, worker
from makan.db import migrate, open_pool

OWNER = os.environ.get("OWNER_DATABASE_URL")
pytestmark = pytest.mark.skipif(not OWNER, reason="needs PostgreSQL: docker compose run --rm tests")
phones = iter(range(10**6))


@pytest.fixture(scope="module")
def pool():
    url = OWNER.rsplit("/", 1)[0]
    with psycopg.connect(url + "/postgres", autocommit=True) as c:
        c.execute("drop database if exists makan_test with (force)")
        c.execute("create database makan_test")
    assert migrate(url + "/makan_test", os.environ["APP_DB_PASSWORD"]) == ["001_init.sql"]
    assert migrate(url + "/makan_test", os.environ["APP_DB_PASSWORD"]) == [], "a second start changes nothing"
    with open_pool(url + "/makan_test", 2) as owner:
        with owner.connection() as c:
            c.execute("insert into services (name_ar, name_en, minutes) values ('كشف', 'Consultation', 30)")
        app = open_pool(os.environ["DATABASE_URL"].rsplit("/", 1)[0] + "/makan_test", 30)
        app.owner = owner
        yield app
        app.close()


@pytest.fixture
def clinic(pool):
    """A new doctor, so that tests don't see each other's patients."""
    return Clinic(pool)


class Clinic:
    def __init__(self, pool):
        self.pool, self.now = pool, config.now()
        with pool.owner.connection() as c:
            self.doctor = c.execute("insert into clinicians (name_ar, name_en) values ('د', 'D') returning id").fetchone()["id"]
            c.execute("insert into clinician_services values (%s, 1)", [self.doctor])

    def sql(self, q, *args):
        with self.pool.connection() as c:
            cur = c.execute(q, args)
            return cur.fetchall() if cur.description else None

    def patient(self):
        return self.sql("insert into patients (name, phone) values ('Test', %s) returning id", f"+20100{next(phones):07}")[0]["id"]

    def appointment(self, hours, patient=None, doctor=None):
        at = self.now + timedelta(hours=hours)
        return self.sql(
            "insert into appointments (clinician_id, patient_id, service_id, during) values (%s, %s, 1, %s) returning id",
            doctor or self.doctor,
            patient or self.patient(),
            TimestamptzRange(at, at + timedelta(minutes=30)),
        )[0]["id"]

    def wait(self, days=1, **v):
        v = {
            "patient_id": self.patient(),
            "service_id": 1,
            "clinician_id": self.doctor,
            "notice_minutes": 0,
            "created_at": self.now - timedelta(days=days),
        } | v
        return self.sql(f"insert into waiting ({', '.join(v)}) values ({', '.join(['%s'] * len(v))}) returning *", *v.values())[0]

    def free(self, hours=2):
        a = self.appointment(hours)
        with self.pool.connection() as c:
            return booking.cancel(c, a, "test", self.now)

    def advance(self, later=0):
        with self.pool.connection() as c:
            while booking.advance(c, self.now + timedelta(seconds=later)):
                pass
        self.sql(
            "update offers set status = 'sent', sent_at = %s, expires_at = %s::timestamptz + make_interval(secs => window_seconds) where status = 'queued'",
            self.now,
            self.now + timedelta(seconds=later),
        )
        self.sql("update messages set status = 'sent' where status = 'queued'")

    def offers(self, opening):
        return self.sql("select * from offers where opening_id = %s order by id", opening)

    def take(self, offer, later=0):
        with self.pool.connection() as c:
            return booking.take(c, offer, self.now + timedelta(seconds=later))

    def status(self, opening):
        return self.sql("select * from openings where id = %s", opening)[0]


def at_once(calls):
    with ThreadPoolExecutor(len(calls)) as ex:
        return [f.result() for f in [ex.submit(c) for c in calls]]


def test_one_slot_and_everybody_says_yes_at_once(clinic):
    for _ in range(20):
        clinic.wait()
    o = clinic.free(hours=1)
    clinic.advance()
    for _ in range(2):  # rounds of six pass without an answer
        clinic.sql("update offers set status = 'expired' where opening_id = %s and status = 'sent'", o)
        clinic.sql("update openings set next_action_at = %s where id = %s", clinic.now, o)
        clinic.advance()
    offers = clinic.offers(o)
    assert len(offers) >= 12
    results = at_once([lambda f=f: clinic.take(f["id"]) for f in offers for _ in range(2)])  # everyone taps twice
    assert results.count("won") == 1
    assert clinic.sql("select count(*) as n from appointments where clinician_id = %s and status = 'booked'", clinic.doctor)[0]["n"] == 1
    assert (
        clinic.sql(
            "select count(*) as n from messages m join offers f on f.patient_id = m.patient_id where f.opening_id = %s and key = 'won'", o
        )[0]["n"]
        == 1
    )
    assert clinic.status(o)["status"] == "filled"


def test_the_database_refuses_a_double_booking_by_itself(clinic):
    clinic.appointment(5)
    with pytest.raises(psycopg.errors.ExclusionViolation):
        clinic.appointment(5.25)


def test_cancelling_twice_opens_one_slot(clinic):
    a = clinic.appointment(3)

    def cancel():
        with clinic.pool.connection() as c:
            return booking.cancel(c, a, "test", clinic.now)

    assert sum(o is not None for o in at_once([cancel] * 8)) == 1


def test_several_workers_ask_each_person_once(clinic):
    for _ in range(9):
        clinic.wait()
    o = clinic.free(hours=10)

    def advance():
        with clinic.pool.connection() as c:
            return booking.advance(c, clinic.now)

    at_once([advance] * 10)
    assert len(clinic.offers(o)) == 3
    assert clinic.sql("select count(*) as n from messages m join offers f on f.id = m.offer_id where f.opening_id = %s", o)[0]["n"] == 3


def test_one_person_gets_one_offer_at_a_time(clinic):
    clinic.wait()
    a, b = clinic.free(hours=10), clinic.free(hours=11)
    clinic.advance()
    assert len(clinic.offers(a)) + len(clinic.offers(b)) == 1
    second = b if clinic.offers(a) else a
    assert clinic.status(second)["status"] == "open", "it waits for that answer instead of giving up"


def test_the_next_round_starts_when_everyone_declines(clinic):
    for d in range(5):
        clinic.wait(days=10 - d)
    o = clinic.free(hours=10)
    clinic.advance()
    first = clinic.offers(o)
    with clinic.pool.connection() as c:
        for f in first:
            booking.end_offer(c, f["id"], "declined", clinic.now)
    clinic.advance()
    assert [f["round"] for f in clinic.offers(o)] == [1, 1, 1, 2, 2]


def test_a_late_yes_counts_while_the_slot_is_free(clinic):
    clinic.wait()
    o = clinic.free(hours=10)
    clinic.advance()
    f = clinic.offers(o)[0]
    clinic.advance(later=4000)
    assert (clinic.offers(o)[0]["status"], clinic.status(o)["status"], clinic.status(o)["reason"]) == ("expired", "unfilled", "nobody_left")
    assert clinic.take(f["id"], later=4001) == "won"
    assert clinic.status(o)["status"] == "filled"
    assert not clinic.sql("select 1 from alerts where opening_id = %s and done_at is null", o)


def test_moving_up_frees_the_later_appointment(clinic):
    p = clinic.patient()
    later = clinic.appointment(72, patient=p)
    clinic.wait(patient_id=p, appointment_id=later)
    o = clinic.free(hours=10)
    clinic.advance()
    assert clinic.take(clinic.offers(o)[0]["id"]) == "won"
    assert clinic.sql("select status from appointments where id = %s", later)[0]["status"] == "moved"
    assert len(clinic.sql("select 1 from openings where freed_by = %s and status = 'open'", later)) == 1


def test_too_late_for_messages_goes_to_the_reception(clinic):
    clinic.wait()
    o = clinic.free(hours=0.5)
    clinic.advance()
    assert (clinic.status(o)["reason"], clinic.offers(o)) == ("too_late", [])
    assert clinic.sql("select kind from alerts where opening_id = %s", o) == [{"kind": "unfilled"}]


def test_someone_booked_elsewhere_meanwhile(clinic):
    w = clinic.wait()
    o = clinic.free(hours=10)
    clinic.advance()
    clinic.appointment(10, patient=w["patient_id"], doctor=Clinic(clinic.pool).doctor)
    assert clinic.take(clinic.offers(o)[0]["id"]) == "clash"
    assert clinic.status(o)["status"] == "open"


def test_the_reception_and_a_patient_at_the_same_moment(clinic):
    clinic.wait(days=5)
    phone = clinic.wait(days=1)
    o = clinic.free(hours=30)
    clinic.advance()
    f = clinic.offers(o)[0]

    def give():
        with clinic.pool.connection() as c:
            return booking.give(c, o, phone["id"], "Reception", clinic.now)

    results = at_once([give, lambda: clinic.take(f["id"])])
    assert results.count("won") == 1


def test_a_button_only_works_for_its_owner(clinic):
    clinic.wait()
    o = clinic.free(hours=10)
    clinic.advance()
    f = clinic.offers(o)[0]
    with clinic.pool.connection() as c:
        talk.handle(
            c,
            {"patient_id": clinic.patient(), "key": "button", "vals": {"action": "yes", "id": str(f["id"])}, "reading": None, "body": None},
            clinic.now,
        )
    assert clinic.status(o)["status"] == "open"


def test_a_crashed_worker_leaves_its_work_to_others(clinic):
    p = clinic.patient()
    clinic.sql(
        "insert into messages (patient_id, direction, key, body, status, wa_id, attempts, next_try_at) values (%s, 'in', 'photo', null, 'reading', %s, 1, now() - interval '1 second')",
        p,
        f"crash-{p}",
    )
    while worker.read_one(clinic.pool):
        pass
    assert clinic.sql("select status from messages where wa_id = %s", f"crash-{p}")[0]["status"] == "handled"


def test_the_application_cannot_rewrite_history(clinic):
    for q in (
        "update events set what = 'x'",
        "delete from events",
        "delete from appointments",
        "update services set minutes = 5",
        "drop table alerts",
    ):
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            clinic.sql(q)


def test_a_busy_day_at_random(clinic):
    """300 random steps from eight sides at once. Afterwards every promise must still hold."""
    seed = random.randrange(10**6)
    rnd = random.Random(seed)
    for d in range(25):
        clinic.wait(days=d)
    appointments = [clinic.appointment(2 + i * 0.5) for i in range(12)]

    def step(kind, n):
        with clinic.pool.connection() as c:
            if kind == "cancel":
                booking.cancel(c, appointments[n % 12], "test", clinic.now)
            elif kind == "advance":
                booking.advance(c, clinic.now + timedelta(seconds=n * 4))
            else:
                live = c.execute(
                    "select f.id from offers f join openings o on o.id = f.opening_id where o.clinician_id = %s order by f.id desc limit 12",
                    [clinic.doctor],
                ).fetchall()
                if live:
                    f = live[n % len(live)]["id"]
                    booking.take(c, f, clinic.now) if kind == "yes" else booking.end_offer(c, f, "declined", clinic.now)

    with ThreadPoolExecutor(8) as ex:
        done = [ex.submit(step, rnd.choice(["cancel", "advance", "advance", "yes", "no"]), rnd.randrange(1000)) for _ in range(300)]
        failed = [
            e for f in done if (e := f.exception()) and not isinstance(e, psycopg.errors.DeadlockDetected)
        ]  # the worker tries those again
    assert not failed, (seed, failed[:2])
    with psycopg.connect(OWNER.rsplit("/", 1)[0] + "/makan_test", row_factory=dict_row) as c:
        filled = c.execute(
            "select o.*, (select count(*) from offers f where f.opening_id = o.id and f.status = 'accepted') as yes from openings o where clinician_id = %s",
            [clinic.doctor],
        ).fetchall()
    assert filled, seed
    for o in filled:
        assert o["yes"] == (o["status"] == "filled"), (seed, o)
        assert (o["filled_by"] is not None) == (o["status"] == "filled"), (seed, o)
    # No patient is both booked and still waiting for the same thing.
    assert not clinic.sql(
        "select 1 from offers f join waiting w on w.id = f.waiting_id where f.status = 'accepted' and w.status <> 'booked'"
    ), seed

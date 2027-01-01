"""An invented clinic for the demo. All names and numbers are made up."""

from datetime import date, datetime, time, timedelta

from psycopg.types.range import TimestamptzRange

from . import config
from .db import Conn

DOCTORS = [("د. ليلى منصور", "Dr Laila Mansour"), ("د. عمر شاهين", "Dr Omar Shahin"), ("د. هنا رفعت", "Dr Hana Refaat")]
SERVICES = [("كشف", "Consultation", 30), ("متابعة", "Follow-up", 15), ("جلسة", "Treatment session", 45)]
# The third doctor doesn't do treatment sessions.
DOES = [(0, 0), (0, 1), (0, 2), (1, 0), (1, 1), (1, 2), (2, 0), (2, 1)]
BOOKED = [
    "نادية كامل",
    "طارق فوزي",
    "رنا سليم",
    "باسم لطفي",
    "سلمى وهبة",
    "شريف عزت",
    "ياسمين حلمي",
    "وائل صبري",
    "دينا رشاد",
    "حازم نصر",
    "إيمان توفيق",
    "مازن شوقي",
    "لبنى غانم",
    "رامي عادل",
    "غادة ماهر",
    "تامر جلال",
    "نهى ثابت",
    "أكرم زكي",
    "سهير بدوي",
    "فادي منير",
    "Karen Miles",
]
# name, days on the list, service, doctor, urgent, wishes
WAITING = [
    ("منال عبده", 19, 0, None, False, {}), ("كريم الشاذلي", 16, 0, 0, False, {"to_time": time(13)}), ("هبة صادق", 14, 1, None, False, {}),
    ("يوسف رمزي", 12, 0, None, False, {"from_time": time(12)}), ("سناء فهمي", 11, 0, None, True, {}), ("مروان حداد", 9, 2, None, False, {}),
    ("ريم البنا", 8, 0, None, False, {"notice_minutes": 1500}), ("عمرو ضيف", 7, 0, 1, False, {}), ("Lina Haddad", 6, 0, None, False, {}),
    ("نجلاء مراد", 5, 1, 2, False, {}), ("زياد قنديل", 4, 0, None, False, {"later": True}), ("أميرة سعد", 3, 0, None, False, {}), ("عصام بكر", 2, 0, None, False, {}), ("داليا فؤاد", 1, 0, None, False, {}),
]  # fmt: skip


def phone(i: int) -> str:
    return f"+2010000002{i:02}"


PHONES = [(phone(i), n) for i, n in enumerate([*BOOKED, *(w[0] for w in WAITING)])]


def clinic_day(today: date) -> date:
    """The next working day. The clinic is closed on Fridays."""
    d = today + timedelta(days=1)
    return d + timedelta(days=1) if d.weekday() == 4 else d


def seed(c: Conn, now: datetime) -> None:
    c.execute("lock table clinicians")
    if c.execute("select 1 from clinicians").fetchone():
        return
    docs = [c.execute("insert into clinicians (name_ar, name_en) values (%s, %s) returning id", d).fetchone()["id"] for d in DOCTORS]
    services = [
        c.execute("insert into services (name_ar, name_en, minutes) values (%s, %s, %s) returning id", s).fetchone()["id"] for s in SERVICES
    ]
    for d, s in DOES:
        c.execute("insert into clinician_services values (%s, %s)", [docs[d], services[s]])
    ids = [
        c.execute(
            "insert into patients (name, phone, language) values (%s, %s, %s) returning id", [n, p, "en" if n.isascii() else "ar"]
        ).fetchone()["id"]
        for p, n in PHONES
    ]
    day = clinic_day(now.astimezone(config.ZONE).date())

    def book(doctor: int, patient: int, service: int, day: date, at: time) -> tuple[int, datetime]:
        start = datetime.combine(day, at, config.ZONE)
        end = start + timedelta(minutes=SERVICES[service][2])
        return c.execute(
            "insert into appointments (clinician_id, patient_id, service_id, during) values (%s, %s, %s, %s) returning id",
            [docs[doctor], patient, services[service], TimestamptzRange(start, end)],
        ).fetchone()["id"], end

    who = iter(ids)
    days_work = [[0, 0, 2, 1, 0, 0, 2], [2, 0, 0, 0, 1, 2, 0], [0, 1, 0, 0, 0, 1, 0]]
    for d, work in enumerate(days_work):
        at = datetime.combine(day, time(10), config.ZONE)
        for k, s in enumerate(work):
            if k == 4:
                at += timedelta(minutes=30)  # a break
            _, at = book(d, next(who), s, day, at.time())
    for i, (_, waited, service, doctor, urgent, wishes) in enumerate(WAITING):
        patient, wishes = ids[len(BOOKED) + i], dict(wishes)
        later = wishes.pop("later", False)
        appointment = book(1, patient, service, clinic_day(day + timedelta(days=2)), time(11))[0] if later else None
        cols = {
            "patient_id": patient,
            "service_id": services[service],
            "clinician_id": docs[doctor] if doctor is not None else None,
            "urgent": urgent,
            "created_at": now - timedelta(days=waited),
            "appointment_id": appointment,
            **wishes,
        }
        c.execute(f"insert into waiting ({', '.join(cols)}) values ({', '.join(['%s'] * len(cols))})", list(cols.values()))

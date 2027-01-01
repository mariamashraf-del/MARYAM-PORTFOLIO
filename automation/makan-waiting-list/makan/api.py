"""The public part: webhooks, the office page and the calendar feeds."""

import hashlib
import hmac
import json
import logging
import os
import re
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from datetime import time as day_time
from pathlib import Path
from typing import Annotated, Literal
from urllib.parse import urlsplit

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import PlainTextResponse
from fastapi.staticfiles import StaticFiles
from psycopg import errors
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from . import booking, config, demo, ics, rules, whatsapp
from .db import migrate, open_pool

SECRET = config.need("SESSION_SECRET").encode()
PASSWORD = config.need("OFFICE_PASSWORD")
WHATSAPP_SECRET, WHATSAPP_VERIFY = config.need("WHATSAPP_APP_SECRET"), config.need("WHATSAPP_VERIFY_TOKEN")
CLINIC_SECRET, CALENDAR_KEY = config.need("CLINIC_SECRET"), config.need("CALENDAR_KEY")
PHONE_ID = config.need("WHATSAPP_PHONE_ID")
HTTPS = os.environ.get("HTTPS") == "true"
STATIC = Path(__file__).parent / "static"
log = logging.getLogger("makan.api")


@asynccontextmanager
async def life(app: FastAPI):
    if owner := os.environ.get("OWNER_DATABASE_URL"):
        migrate(owner, config.need("APP_DB_PASSWORD"))
        if config.DEMO:
            with open_pool(owner, 1) as p, p.connection() as c:
                demo.seed(c, config.now())
    app.state.pool = open_pool()
    yield
    app.state.pool.close()


app = FastAPI(title="Makan", lifespan=life, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def guard(req: Request, call_next):
    if int(req.headers.get("content-length") or 0) > 300_000 or "chunked" in req.headers.get("transfer-encoding", ""):
        return PlainTextResponse("Too large", 413)
    # A page on another site can't act with a signed-in person's cookie.
    origin = req.headers.get("origin")
    if (
        req.method not in ("GET", "HEAD")
        and req.url.path.startswith("/api/")
        and origin
        and urlsplit(origin).netloc != req.headers.get("host")
    ):
        return PlainTextResponse("Wrong origin", 403)
    r = await call_next(req)
    r.headers["Content-Security-Policy"] = "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    r.headers["X-Content-Type-Options"] = "nosniff"
    r.headers["Referrer-Policy"] = "no-referrer"
    r.headers["Cache-Control"] = "no-store" if req.url.path.startswith(("/api/", "/calendar/")) else "no-cache"
    return r


# ---- signing in ----


def _sign(value: str) -> str:
    return hmac.new(SECRET, value.encode(), hashlib.sha256).hexdigest()


def staff(req: Request) -> str:
    name, _, rest = req.cookies.get("makan", "").partition("|")
    until, _, mark = rest.partition("|")
    if not mark or not hmac.compare_digest(mark, _sign(f"{name}|{until}")) or int(until) < time.time():
        raise HTTPException(401)
    return bytes.fromhex(name).decode()


Staff = Annotated[str, Depends(staff)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
tries: dict[str, deque] = defaultdict(deque)


class SignIn(BaseModel):
    name: Name
    password: str = Field(max_length=200)


@app.post("/api/login")
def login(body: SignIn, req: Request, res: Response):
    who = tries[req.client.host if req.client else "?"]
    while who and who[0] < time.time() - 300:
        who.popleft()
    if len(who) >= 10:
        raise HTTPException(429, "Too many tries. Wait five minutes.")
    if not hmac.compare_digest(body.password.encode(), PASSWORD.encode()):
        who.append(time.time())
        raise HTTPException(403, "Wrong password.")
    value = f"{body.name.encode().hex()}|{int(time.time()) + 43200}"
    res.set_cookie("makan", f"{value}|{_sign(value)}", max_age=43200, httponly=True, samesite="strict", secure=HTTPS)
    return {"name": body.name}


@app.post("/api/logout")
def logout(res: Response):
    res.delete_cookie("makan")
    return {}


@app.get("/api/me")
def me(req: Request):
    try:
        name = staff(req)
    except HTTPException:
        name = None
    return {
        "name": name,
        "clinic": config.CLINIC,
        "demo": config.DEMO,
        "reader": os.environ.get("AI_MODEL"),
        "today": config.now().astimezone(config.ZONE).date(),
    }


def db(req: Request):
    with req.app.state.pool.connection() as c:
        yield c


Db = Annotated[booking.Conn, Depends(db, scope="function")]


# ---- webhooks: check, store, answer ----


async def raw(req: Request) -> bytes:
    """Signatures are made over the exact bytes, so nothing may parse the body first."""
    return await req.body()


Raw = Annotated[bytes, Depends(raw)]


@app.get("/hooks/whatsapp")
def whatsapp_hello(req: Request):
    q = req.query_params
    if q.get("hub.mode") == "subscribe" and hmac.compare_digest(q.get("hub.verify_token", "").encode(), WHATSAPP_VERIFY.encode()):
        return PlainTextResponse(q.get("hub.challenge", ""))
    raise HTTPException(403)


@app.post("/hooks/whatsapp")
def whatsapp_hook(body: Raw, req: Request, c: Db):
    if not whatsapp.signed(body, req.headers.get("x-hub-signature-256"), WHATSAPP_SECRET):
        raise HTTPException(401)
    try:
        messages, receipts = whatsapp.parse(json.loads(body), PHONE_ID)
    except (ValueError, AttributeError, TypeError) as e:
        raise HTTPException(400) from e
    for m in messages:
        p = c.execute("select id from patients where phone = %s", [m["phone"]]).fetchone()
        if not p:
            log.info("a message from a number that is not a patient was ignored")
            continue
        c.execute(
            "insert into messages (patient_id, direction, key, vals, body, wa_id, status) values (%s, 'in', %s, %s, %s, %s, 'received') on conflict (wa_id) do nothing",
            [p["id"], m["kind"], Jsonb(m["vals"]), m["body"], m["wa_id"]],
        )
    for r in receipts:
        if r["status"] != "failed":
            c.execute(
                "update messages set status = %s where wa_id = %s and direction = 'out' and status in ('sent', 'delivered')",
                [r["status"], r["wa_id"]],
            )
        elif m := c.execute(
            "update messages set status = 'failed', error = %s where wa_id = %s and direction = 'out' and status = 'sent' returning *",
            [r["error"], r["wa_id"]],
        ).fetchone():
            from .worker import undelivered

            undelivered(c, m, config.now())
    return {}


class ClinicEvent(BaseModel):
    appointment_id: int
    event: Literal["cancelled"]


@app.post("/hooks/clinic")
def clinic_hook(body: Raw, req: Request, c: Db):
    """For the clinic's own system: tell Makan that an appointment was cancelled there."""
    stamp = req.headers.get("x-timestamp", "")
    good = hmac.compare_digest(
        req.headers.get("x-clinic-signature", ""),
        "sha256=" + hmac.new(CLINIC_SECRET.encode(), stamp.encode() + b"." + body, hashlib.sha256).hexdigest(),
    )
    if not good or not stamp.isdigit() or abs(time.time() - int(stamp)) > 300:
        raise HTTPException(401)
    try:
        e = ClinicEvent.model_validate_json(body)
    except ValueError as x:
        raise HTTPException(422) from x
    return {"opening": booking.cancel(c, e.appointment_id, "clinic system", config.now())}


# ---- the office ----


def _bounds(day: date) -> tuple[datetime, datetime]:
    start = datetime.combine(day, day_time(0), config.ZONE)
    return start, datetime.combine(day + timedelta(days=1), day_time(0), config.ZONE)


@app.get("/api/day")
def day(date: date, c: Db, _: Staff):
    a, b = _bounds(date)
    return {
        "clinicians": c.execute("select * from clinicians order by id").fetchall(),
        "appointments": c.execute(
            """select a.id, a.clinician_id, lower(a.during) as starts, upper(a.during) as ends, a.booked_by, p.name as patient, p.phone, s.name_ar, s.name_en, o.id as opening_id
               from appointments a join patients p on p.id = a.patient_id join services s on s.id = a.service_id left join openings o on o.filled_by = a.id
               where a.status = 'booked' and a.during && tstzrange(%s, %s) order by lower(a.during)""", [a, b]).fetchall(),
        "openings": c.execute(
            """select o.id, o.clinician_id, lower(o.during) as starts, upper(o.during) as ends, o.status, o.reason, o.round,
                      (select count(*) from offers f where f.opening_id = o.id and f.status in ('queued', 'sent')) as thinking,
                      (select max(expires_at) from offers f where f.opening_id = o.id and f.status = 'sent') as expires_at
               from openings o where o.status in ('open', 'unfilled') and o.during && tstzrange(%s, %s) and lower(o.during) > now()
                 and not exists (select 1 from appointments x where x.clinician_id = o.clinician_id and x.status = 'booked' and x.during && o.during)""", [a, b]).fetchall(),
        "alerts": c.execute("select a.*, p.name as patient, p.phone, lower(o.during) as starts from alerts a left join patients p on p.id = a.patient_id left join openings o on o.id = a.opening_id where a.done_at is null order by a.kind = 'medical' desc, a.id desc limit 50").fetchall(),
        "now": config.now(),
    }  # fmt: skip


@app.get("/api/openings/{id}")
def opening(id: int, c: Db, _: Staff):
    o = c.execute(
        "select o.*, lower(o.during) as starts, upper(o.during) as ends, d.name_ar, d.name_en, p.name as winner from openings o join clinicians d on d.id = o.clinician_id left join appointments a on a.id = o.filled_by left join patients p on p.id = a.patient_id where o.id = %s",
        [id],
    ).fetchone()
    if not o:
        raise HTTPException(404)
    del o["during"]
    now = config.now().astimezone(config.ZONE)
    slot = rules.Slot(o["clinician_id"], o["starts"].astimezone(config.ZONE), o["ends"].astimezone(config.ZONE))
    return o | {
        "offers": c.execute(
            "select f.*, p.name as patient, p.phone from offers f join patients p on p.id = f.patient_id where opening_id = %s order by f.round, f.id",
            [id],
        ).fetchall(),
        "events": c.execute(
            "select e.at, e.actor, e.what, e.detail, p.name as patient from events e left join patients p on p.id = e.patient_id where opening_id = %s order by e.id",
            [id],
        ).fetchall(),
        # For the phone: everyone this slot could work for, in order.
        "could_call": [{"waiting_id": p.id, "patient": r["name"], "phone": r["phone"]} for p, r in _suitable(c, slot, now)]
        if o["status"] in ("open", "unfilled")
        else [],
        "now": config.now(),
    }


def _suitable(c, slot: rules.Slot, now: datetime) -> list[tuple[rules.Person, dict]]:
    people = [booking.to_person(r) for r in c.execute(booking.PERSON).fetchall()]
    fit = rules.choose(people, slot, now, rules.Round(20, 0))
    names = {
        r["id"]: r
        for r in c.execute(
            "select w.id, p.name, p.phone from waiting w join patients p on p.id = w.patient_id where w.id = any(%s)", [[p.id for p in fit]]
        ).fetchall()
    }
    return [(p, names[p.id]) for p in fit]


@app.post("/api/appointments/{id}/cancel")
def cancel(id: int, c: Db, who: Staff):
    if not c.execute("select 1 from appointments where id = %s and status = 'booked'", [id]).fetchone():
        raise HTTPException(409, "This appointment is already cancelled.")
    return {"opening": booking.cancel(c, id, who, config.now())}


@app.post("/api/openings/{id}/close")
def close(id: int, c: Db, who: Staff):
    """Keep the slot free: no more offers."""
    o = c.execute("select status from openings where id = %s for update", [id]).fetchone()
    if not o or o["status"] not in ("open", "unfilled"):
        raise HTTPException(409, "This slot is no longer open.")
    booking.finish(c, id, "closed", who, config.now())
    c.execute("update alerts set done_at = now(), done_by = %s where opening_id = %s and done_at is null", [who, id])
    return {}


class Give(BaseModel):
    waiting_id: int


@app.post("/api/openings/{id}/give")
def give(id: int, body: Give, c: Db, who: Staff):
    result = booking.give(c, id, body.waiting_id, who, config.now())
    if result != "won":
        raise HTTPException(
            409,
            {
                "gone": "Someone else has it already.",
                "clash": "This patient has another appointment at that time.",
                "misfit": "This doctor can't do that in the time available.",
            }[result],
        )
    return {}


@app.post("/api/alerts/{id}/done")
def alert_done(id: int, c: Db, who: Staff):
    c.execute("update alerts set done_at = now(), done_by = %s where id = %s and done_at is null", [who, id])
    return {}


@app.get("/api/waiting")
def waiting(c: Db, _: Staff):
    return {
        "waiting": c.execute(
            """select w.*, p.name as patient, p.phone, s.name_ar, s.name_en, d.name_ar as doctor_ar, d.name_en as doctor_en, lower(a.during) as has_appointment,
                      (select count(*) from offers f where f.waiting_id = w.id and f.sent_at is not null) as offers
               from waiting w join patients p on p.id = w.patient_id join services s on s.id = w.service_id left join clinicians d on d.id = w.clinician_id left join appointments a on a.id = w.appointment_id
               where w.status = 'waiting' order by w.urgent desc, w.created_at""").fetchall(),
        "services": c.execute("select * from services order by id").fetchall(),
        "clinicians": c.execute("select * from clinicians order by id").fetchall(),
        "now": config.now(),
    }  # fmt: skip


class NewWaiting(BaseModel):
    name: Name
    phone: str
    language: Literal["ar", "en"] = "ar"
    service_id: int
    clinician_id: int | None = None
    urgent: bool = False
    from_time: day_time = day_time(0)
    to_time: day_time = day_time(23, 59)
    notice_minutes: int = Field(60, ge=0, le=10080)
    agreed: Literal[True]  # the patient agreed to WhatsApp messages

    @field_validator("phone")
    @classmethod
    def egyptian_or_international(cls, v: str) -> str:
        d = re.sub(r"[\s\-()]", "", v).translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789"))
        d = re.sub(r"^00", "+", d)
        if re.fullmatch(r"01[0125]\d{8}", d):
            d = "+2" + d
        if not re.fullmatch(r"\+[1-9]\d{7,14}", d):
            raise ValueError("Write the number like 01012345678, or with + and the country code.")
        return d

    @model_validator(mode="after")
    def order(self):
        if self.from_time >= self.to_time:
            raise ValueError("The end of the day must be after its start.")
        return self


@app.post("/api/waiting", status_code=201)
def add_waiting(b: NewWaiting, c: Db, who: Staff):
    p = c.execute(
        "insert into patients (name, phone, language) values (%s, %s, %s) on conflict (phone) do update set name = excluded.name, language = excluded.language, opted_out = false returning id",
        [b.name, b.phone, b.language],
    ).fetchone()["id"]
    try:
        # If they already have a later appointment for this, an earlier one replaces it.
        w = c.execute(
            """insert into waiting (patient_id, service_id, clinician_id, urgent, from_time, to_time, notice_minutes, appointment_id)
               values (%s, %s, %s, %s, %s, %s, %s, (select id from appointments where patient_id = %s and service_id = %s and status = 'booked' and lower(during) > now() order by lower(during) limit 1)) returning id""",
            [p, b.service_id, b.clinician_id, b.urgent, b.from_time, b.to_time, b.notice_minutes, p, b.service_id],
        ).fetchone()["id"]
    except errors.UniqueViolation as e:
        raise HTTPException(409, "This patient is already on the list for this service.") from e
    except errors.ForeignKeyViolation as e:
        raise HTTPException(422, "Unknown service or doctor.") from e
    booking.log(c, who, "joined_list", patient=p)
    return {"id": w}


@app.delete("/api/waiting/{id}")
def remove_waiting(id: int, c: Db, who: Staff):
    w = c.execute("select patient_id from waiting where id = %s and status = 'waiting'", [id]).fetchone()
    if not w:
        raise HTTPException(404)
    booking.leave(c, w["patient_id"], who, config.now(), id)
    return {}


@app.get("/calendar/{id}.ics")
def calendar(id: int, key: str, c: Db):
    if not hmac.compare_digest(key.encode(), CALENDAR_KEY.encode()):
        raise HTTPException(403)
    d = c.execute("select name_en from clinicians where id = %s", [id]).fetchone()
    if not d:
        raise HTTPException(404)
    rows = c.execute(
        "select a.id, a.during, p.name as patient from appointments a join patients p on p.id = a.patient_id where a.clinician_id = %s and a.status = 'booked' and upper(a.during) > now() - interval '7 days' order by lower(a.during)",
        [id],
    ).fetchall()
    return Response(ics.feed(d["name_en"], rows, config.now()), media_type="text/calendar; charset=utf-8")


@app.get("/healthz")
def health(c: Db):
    c.execute("select 1")
    return {"ok": True}


app.mount("/", StaticFiles(directory=STATIC, html=True))

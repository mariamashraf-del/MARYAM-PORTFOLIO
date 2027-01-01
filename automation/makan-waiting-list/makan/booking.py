"""Every change to appointments, openings and offers. Each function runs inside the caller's transaction.

Locks are always taken in the same order, so two answers can't block each other:
opening, then offers, then waiting list, then appointments.
"""

from datetime import datetime, timedelta

from psycopg import errors
from psycopg.types.json import Jsonb
from psycopg.types.range import TimestamptzRange

from . import config, rules
from .db import Conn

LIVE = ("queued", "sent")
PERSON = """
select w.id, w.patient_id, s.minutes, w.created_at, w.clinician_id, w.urgent, w.from_day, w.to_day, w.weekdays, w.from_time, w.to_time, w.notice_minutes,
       (select array_agg(clinician_id) from clinician_services cs where cs.service_id = w.service_id) as clinicians,
       (select lower(a.during) from appointments a where a.id = w.appointment_id and a.status = 'booked') as has_appointment
from waiting w join services s on s.id = w.service_id join patients p on p.id = w.patient_id
where w.status = 'waiting' and not p.opted_out"""


def log(c: Conn, actor: str, what: str, *, opening: int | None = None, patient: int | None = None, **detail) -> None:
    c.execute(
        "insert into events (actor, what, opening_id, patient_id, detail) values (%s, %s, %s, %s, %s)",
        [actor, what, opening, patient, Jsonb(detail)],
    )


def alert(c: Conn, kind: str, *, patient: int | None = None, opening: int | None = None, detail: str | None = None) -> None:
    c.execute("insert into alerts (kind, patient_id, opening_id, detail) values (%s, %s, %s, %s)", [kind, patient, opening, detail])


def say(c: Conn, patient: int, key: str, *, offer: int | None = None, appointment: int | None = None) -> None:
    """Queues a message in the same transaction as the change it tells about. The worker sends it."""
    vals = {"appointment": appointment} if appointment else {}
    c.execute(
        "insert into messages (patient_id, direction, key, vals, offer_id, status) values (%s, 'out', %s, %s, %s, 'queued')",
        [patient, key, Jsonb(vals), offer],
    )


def to_person(r: dict) -> rules.Person:
    return rules.Person(
        id=r["id"], patient_id=r["patient_id"], minutes=r["minutes"], since=r["created_at"], clinician_id=r["clinician_id"], clinicians=tuple(r["clinicians"] or ()),
        urgent=r["urgent"], from_day=r["from_day"], to_day=r["to_day"], weekdays=tuple(r["weekdays"]) if r["weekdays"] is not None else None,
        from_time=r["from_time"], to_time=r["to_time"], notice=r["notice_minutes"], has_appointment=r["has_appointment"],
    )  # fmt: skip


def cancel(c: Conn, appointment: int, actor: str, now: datetime, status: str = "cancelled") -> int | None:
    """Cancels an appointment and opens its slot. Cancelling twice does nothing. Returns the new opening."""
    a = c.execute("update appointments set status = %s where id = %s and status = 'booked' returning *", [status, appointment]).fetchone()
    if not a:
        return None
    c.execute("update waiting set appointment_id = null where appointment_id = %s", [appointment])
    if a["during"].lower <= now:
        return None
    try:
        with c.transaction():
            o = c.execute(
                "insert into openings (clinician_id, during, freed_by, next_action_at) values (%s, %s, %s, %s) returning id",
                [a["clinician_id"], a["during"], appointment, now],
            ).fetchone()["id"]
    except (errors.ExclusionViolation, errors.UniqueViolation):
        return None
    log(c, actor, "freed", opening=o, patient=a["patient_id"], moved=status == "moved")
    return o


def finish(
    c: Conn,
    opening: int,
    status: str,
    actor: str,
    now: datetime,
    *,
    reason: str | None = None,
    appointment: int | None = None,
    tell: bool = True,
) -> None:
    c.execute(
        "update openings set status = %s, reason = %s, filled_by = %s, finished_at = %s where id = %s",
        [status, reason, appointment, now, opening],
    )
    for o in c.execute(
        "update offers set status = 'gone' where opening_id = %s and status in ('queued', 'sent') returning id, patient_id, sent_at",
        [opening],
    ).fetchall():
        c.execute("update messages set status = 'dropped' where offer_id = %s and status = 'queued'", [o["id"]])
        if tell and o["sent_at"]:
            say(c, o["patient_id"], "gone")
    log(c, actor, status, opening=opening, **({"reason": reason} if reason else {}))


def advance(c: Conn, now: datetime) -> bool:
    """Takes one opening whose time has come and does its next step. Several workers may call this at once."""
    o = c.execute(
        "select * from openings where status = 'open' and next_action_at <= %s order by next_action_at for update skip locked limit 1",
        [now],
    ).fetchone()
    if not o:
        return False
    oid, local = o["id"], now.astimezone(config.ZONE)
    expired = c.execute(
        "update offers set status = 'expired' where opening_id = %s and status = 'sent' and expires_at <= %s returning patient_id",
        [oid, now],
    ).fetchall()
    for e in expired:
        log(c, "timer", "no_answer", opening=oid, patient=e["patient_id"])
    live = c.execute(
        "select max(coalesce(expires_at, %s::timestamptz + interval '30 seconds')) as t from offers where opening_id = %s and status in ('queued', 'sent')",
        [now, oid],
    ).fetchone()["t"]
    if live:
        c.execute("update openings set next_action_at = %s where id = %s", [live, oid])
        return True
    slot = rules.Slot(o["clinician_id"], o["during"].lower.astimezone(config.ZONE), o["during"].upper.astimezone(config.ZONE))
    left = (slot.starts - local).total_seconds() / 60
    round_ = rules.plan(left)
    if not round_:
        finish(c, oid, "unfilled", "rules", now, reason="too_late")
        alert(c, "unfilled", opening=oid, detail="too_late")
        return True
    wake = rules.quiet_until(local, config.QUIET_FROM, config.QUIET_TO)
    if wake:
        c.execute("update openings set next_action_at = %s where id = %s", [wake, oid])
        log(c, "rules", "waits_for_morning", opening=oid)
        return True

    # Someone with an offer for another opening is skipped for now: two open questions at once are confusing.
    rows = c.execute(
        PERSON
        + """ and not exists (select 1 from offers x where x.patient_id = w.patient_id and (x.opening_id = %s or x.status in ('queued', 'sent')))
          and not exists (select 1 from appointments a where a.patient_id = w.patient_id and a.status = 'booked' and a.during && %s and a.id is distinct from w.appointment_id)""",
        [oid, o["during"]],
    ).fetchall()
    chosen, number = 0, o["round"] + 1
    for p in rules.choose([to_person(r) for r in rows], slot, local, round_):
        new = c.execute(
            """insert into offers (opening_id, waiting_id, patient_id, round, window_seconds, because) values (%s, %s, %s, %s, %s, %s) on conflict do nothing returning id""",
            [oid, p.id, p.patient_id, number, max(1, round(round_.window * config.MINUTE)), Jsonb(rules.because(p, now))],
        ).fetchone()
        if new:
            chosen += 1
            say(c, p.patient_id, "offer_move" if p.has_appointment else "offer", offer=new["id"])
            log(c, "rules", "asked", opening=oid, patient=p.patient_id, round=number, minutes=round_.window)
    if chosen:
        c.execute("update openings set round = %s, next_action_at = %s where id = %s", [number, now + timedelta(seconds=30), oid])
        return True
    # Someone this slot would suit may be thinking about another offer. Look again when that ends.
    busy = c.execute(
        PERSON
        + " and exists (select 1 from offers x where x.patient_id = w.patient_id and x.status in ('queued', 'sent')) and not exists (select 1 from offers x where x.patient_id = w.patient_id and x.opening_id = %s)",
        [oid],
    ).fetchall()
    if rules.choose([to_person(r) for r in busy], slot, local, round_):
        c.execute("update openings set next_action_at = %s where id = %s", [now + timedelta(seconds=max(1, config.MINUTE)), oid])
        return True
    finish(c, oid, "unfilled", "rules", now, reason="nobody_left")
    alert(c, "unfilled", opening=oid, detail="nobody_left")
    return True


def _book(c: Conn, o: dict, w: dict, actor: str, now: datetime) -> int | None:
    """Gives an opening to one place on the list. The opening is already locked."""
    minutes = c.execute("select minutes from services where id = %s", [w["service_id"]]).fetchone()["minutes"]
    starts = o["during"].lower
    try:
        with c.transaction():
            # Releasing the later appointment first lets someone move within the same morning.
            if w["appointment_id"]:
                cancel(c, w["appointment_id"], actor, now, "moved")
            a = c.execute(
                "insert into appointments (clinician_id, patient_id, service_id, during, booked_by) values (%s, %s, %s, %s, %s) returning id",
                [o["clinician_id"], w["patient_id"], w["service_id"], TimestamptzRange(starts, starts + timedelta(minutes=minutes)), actor],
            ).fetchone()["id"]
            c.execute("update waiting set status = 'booked', appointment_id = null where id = %s", [w["id"]])
    except errors.ExclusionViolation:
        return None
    return a


def take(c: Conn, offer: int, now: datetime) -> str:
    """A patient says yes. Returns won, already (it is theirs), told (they know it is gone), gone or clash."""
    f = c.execute("select opening_id, patient_id, waiting_id from offers where id = %s", [offer]).fetchone()
    # Everyone who says yes to this slot stands in line here. The first one through gets it.
    o = c.execute("select * from openings where id = %s for update", [f["opening_id"]]).fetchone()
    mine = c.execute("select status from offers where id = %s for update", [offer]).fetchone()["status"]
    if mine == "accepted":
        return "already"
    if mine == "gone":
        return "told"
    w = c.execute("select * from waiting where id = %s for update", [f["waiting_id"]]).fetchone()
    # A late yes still counts while nobody else has the slot.
    if o["status"] not in ("open", "unfilled") or o["during"].lower <= now or w["status"] != "waiting":
        c.execute("update offers set status = 'gone', answered_at = %s where id = %s", [now, offer])
        log(c, "patient", "too_late", opening=o["id"], patient=f["patient_id"])
        return "gone"
    a = _book(c, o, w, "makan", now)
    if not a:
        c.execute("update offers set status = 'declined', answered_at = %s where id = %s", [now, offer])
        c.execute("update openings set next_action_at = %s where id = %s", [now, o["id"]])
        alert(c, "clash", patient=f["patient_id"], opening=o["id"])
        return "clash"
    c.execute("update offers set status = 'accepted', answered_at = %s where id = %s", [now, offer])
    log(c, "patient", "said_yes", opening=o["id"], patient=f["patient_id"])
    say(c, f["patient_id"], "won", appointment=a)
    finish(c, o["id"], "filled", "makan", now, appointment=a)
    c.execute(
        "update alerts set done_at = %s, done_by = 'makan' where opening_id = %s and kind = 'unfilled' and done_at is null", [now, o["id"]]
    )
    # An offer for another slot no longer makes sense.
    for other in c.execute("select id from offers where patient_id = %s and status in ('queued', 'sent')", [f["patient_id"]]).fetchall():
        c.execute("update offers set status = 'gone' where id = %s", [other["id"]])
    return "won"


def end_offer(c: Conn, offer: int, status: str, now: datetime) -> bool:
    """A no, or a message that could not be delivered. The next round starts at once if nobody else is thinking."""
    opening = c.execute("select opening_id from offers where id = %s", [offer]).fetchone()["opening_id"]
    c.execute("select 1 from openings where id = %s for update", [opening])
    f = c.execute(
        "update offers set status = %s, answered_at = %s where id = %s and status in ('queued', 'sent') returning patient_id",
        [status, now, offer],
    ).fetchone()
    if not f:
        return False
    log(
        c,
        "patient" if status == "declined" else "whatsapp",
        "said_no" if status == "declined" else "undelivered",
        opening=opening,
        patient=f["patient_id"],
    )
    c.execute(
        "update openings set next_action_at = %s where id = %s and status = 'open' and not exists (select 1 from offers where opening_id = %s and status in ('queued', 'sent'))",
        [now, opening, opening],
    )
    return True


def leave(c: Conn, patient: int, actor: str, now: datetime, waiting: int | None = None) -> None:
    """Off the list: one place when staff remove it, everything when the patient asks for it."""
    for f in c.execute(
        "select id from offers where patient_id = %s and status in ('queued', 'sent') and (%s::bigint is null or waiting_id = %s)",
        [patient, waiting, waiting],
    ).fetchall():
        end_offer(c, f["id"], "declined", now)
    c.execute(
        "update waiting set status = 'left' where patient_id = %s and status = 'waiting' and (%s::bigint is null or id = %s)",
        [patient, waiting, waiting],
    )
    if waiting is None:
        c.execute("update patients set opted_out = true where id = %s", [patient])
    log(c, actor, "left_list", patient=patient)


def give(c: Conn, opening: int, waiting: int, actor: str, now: datetime) -> str:
    """The reception has someone on the phone and books the slot by hand."""
    o = c.execute("select * from openings where id = %s for update", [opening]).fetchone()
    w = c.execute("select * from waiting where id = %s for update", [waiting]).fetchone()
    if not o or not w or o["status"] not in ("open", "unfilled") or w["status"] != "waiting" or o["during"].lower <= now:
        return "gone"
    row = c.execute(PERSON + " and w.id = %s", [waiting]).fetchone()
    slot = rules.Slot(o["clinician_id"], o["during"].lower.astimezone(config.ZONE), o["during"].upper.astimezone(config.ZONE))
    # On the phone, wishes can change. What the doctor does and how long it takes can't.
    if not row or rules.misfit(to_person(row), slot, now.astimezone(config.ZONE), 0) in ("service", "length"):
        return "misfit"
    c.execute(
        "update offers set status = 'accepted', answered_at = %s where opening_id = %s and patient_id = %s", [now, opening, w["patient_id"]]
    )
    a = _book(c, o, w, actor, now)
    if not a:
        return "clash"
    say(c, w["patient_id"], "won", appointment=a)
    finish(c, opening, "filled", actor, now, appointment=a)
    c.execute("update alerts set done_at = %s, done_by = %s where opening_id = %s and done_at is null", [now, actor, opening])
    return "won"

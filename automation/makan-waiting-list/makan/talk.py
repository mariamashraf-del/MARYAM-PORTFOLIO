"""One incoming message: what it means, and what happens next."""

from datetime import datetime, timedelta

from . import booking, reader
from .db import Conn
from .words import is_emergency


def current_offer(c: Conn, patient: int, now: datetime) -> dict | None:
    """The offer a free-text reply is about: an open one, or else the last one from the past day."""
    return c.execute(
        """select f.*, o.status as opening_status from offers f join openings o on o.id = f.opening_id
           where f.patient_id = %s and f.sent_at > %s order by f.status in ('queued', 'sent') desc, f.sent_at desc limit 1""",
        [patient, now - timedelta(days=1)],
    ).fetchone()


def read(text: str, offered: bool) -> dict:
    """Runs outside any transaction, because a model can take seconds."""
    if is_emergency(text):
        return {"intent": "medical", "by": "emergency words"}
    try:
        return reader.read(text, offered)
    except reader.ReaderDown as e:
        return {"intent": None, "error": str(e)}


def handle(c: Conn, m: dict, now: datetime) -> None:
    patient, kind, reading = m["patient_id"], m["key"], m["reading"] or {}
    c.execute("update patients set last_wrote_at = %s where id = %s", [now, patient])
    if kind == "button":
        return _button(c, patient, m["vals"]["action"], int(m["vals"]["id"]), now)
    offer = current_offer(c, patient, now)
    live = offer and offer["status"] in booking.LIVE
    if kind != "text":
        return _unclear(c, patient, offer if live else None, f"[{kind}]")

    text, intent = m["body"] or "", reading.get("intent")
    if intent == "medical":
        booking.say(c, patient, "medical")
        booking.alert(c, "medical", patient=patient, detail=text)
    elif intent is None:
        booking.alert(c, "unread", patient=patient, detail=text)
        booking.say(c, patient, "tap" if live else "to_staff", offer=offer["id"] if live else None)
    elif intent == "accept" and offer:
        _yes(c, patient, offer["id"], now)
    elif intent == "decline" and offer:
        _no(c, patient, offer["id"], now)
    elif intent == "leave_list":
        booking.leave(c, patient, "patient", now)
        booking.say(c, patient, "left")
    elif intent == "cancel_appointment":
        _ask_cancel(c, patient, text, now)
    elif intent == "question":
        booking.say(c, patient, "to_staff")
        booking.alert(c, "question", patient=patient, detail=text)
    else:
        _unclear(c, patient, offer if live else None, text)


def _button(c: Conn, patient: int, action: str, ref: int, now: datetime) -> None:
    # A button only works for the person it was sent to.
    if action in ("yes", "no"):
        if c.execute("select 1 from offers where id = %s and patient_id = %s", [ref, patient]).fetchone():
            (_yes if action == "yes" else _no)(c, patient, ref, now)
        return
    a = c.execute("select * from appointments where id = %s and patient_id = %s", [ref, patient]).fetchone()
    if action == "keep" or not a:
        booking.say(c, patient, "kept" if a else "to_staff")
    elif a["status"] == "booked" and a["during"].lower > now:
        booking.cancel(c, ref, "patient", now)
        booking.say(c, patient, "cancelled", appointment=ref)


def _yes(c: Conn, patient: int, offer: int, now: datetime) -> None:
    result = booking.take(c, offer, now)
    if result in ("gone", "clash"):
        booking.say(c, patient, "gone" if result == "gone" else "to_staff")


def _no(c: Conn, patient: int, offer: int, now: datetime) -> None:
    if c.execute("select status from offers where id = %s", [offer]).fetchone()["status"] == "accepted":
        booking.say(c, patient, "to_staff")
        booking.alert(c, "changed_mind", patient=patient)
    else:
        booking.end_offer(c, offer, "declined", now)
        booking.say(c, patient, "declined")


def _ask_cancel(c: Conn, patient: int, text: str, now: datetime) -> None:
    booked = c.execute(
        "select id from appointments where patient_id = %s and status = 'booked' and lower(during) > %s", [patient, now]
    ).fetchall()
    if len(booked) == 1:  # always confirmed with a button before anything is cancelled
        booking.say(c, patient, "ask_cancel", appointment=booked[0]["id"])
    else:
        booking.say(c, patient, "to_staff")
        booking.alert(c, "wants_to_cancel", patient=patient, detail=text)


def _unclear(c: Conn, patient: int, offer: dict | None, text: str) -> None:
    if offer and offer["unclear"] == 0:
        c.execute("update offers set unclear = 1 where id = %s", [offer["id"]])
        booking.say(c, patient, "tap", offer=offer["id"])
    else:
        booking.say(c, patient, "to_staff")
        booking.alert(c, "unclear", patient=patient, detail=text)

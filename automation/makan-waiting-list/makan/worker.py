"""Background work: read replies, move openings on, send messages. Any number of these may run side by side.

All state and every timer live in PostgreSQL. A worker that stops leaves nothing behind but a lease that runs out.
"""

import logging
import os
import signal
import threading
import time
from datetime import timedelta

from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool

from . import booking, config, talk, texts, whatsapp
from .db import open_pool

log = logging.getLogger("makan.worker")
LEASE, TRIES = timedelta(minutes=2), 3
# One message per patient at a time, in order. Different patients don't wait for each other.
CLAIM = """
update messages set status = %(busy)s, attempts = attempts + 1, next_try_at = %(lease)s where id = (
  select m.id from messages m where m.status in (%(ready)s, %(busy)s) and m.next_try_at <= %(now)s
    and not exists (select 1 from messages e where e.patient_id = m.patient_id and e.id < m.id and e.status in (%(ready)s, %(busy)s))
  order by m.id for update skip locked limit 1
) returning *"""


def claim(pool: ConnectionPool, ready: str, busy: str) -> dict | None:
    now = config.now()
    with pool.connection() as c:
        return c.execute(CLAIM, {"ready": ready, "busy": busy, "now": now, "lease": now + LEASE}).fetchone()


def read_one(pool: ConnectionPool) -> bool:
    m = claim(pool, "received", "reading")
    if not m:
        return False
    if m["attempts"] > TRIES:
        with pool.connection() as c:
            c.execute("update messages set status = 'failed' where id = %s", [m["id"]])
            booking.alert(c, "unread", patient=m["patient_id"], detail=m["body"])
        return True
    if m["key"] == "text" and not m["reading"]:
        with pool.connection() as c:
            offer = talk.current_offer(c, m["patient_id"], config.now())
        m["reading"] = talk.read(m["body"] or "", bool(offer))
    with pool.connection() as c:
        if c.execute(
            "update messages set status = 'handled', reading = %s where id = %s and status = 'reading'", [Jsonb(m["reading"]), m["id"]]
        ).rowcount:
            talk.handle(c, m, config.now())
    return True


def send_one(pool: ConnectionPool) -> bool:
    m = claim(pool, "queued", "sending")
    if not m:
        return False
    now = config.now()
    with pool.connection() as c:
        p = c.execute("select * from patients where id = %s", [m["patient_id"]]).fetchone()
        offer = (
            c.execute(
                "select f.*, o.during, o.clinician_id, w.appointment_id as old from offers f join openings o on o.id = f.opening_id join waiting w on w.id = f.waiting_id where f.id = %s",
                [m["offer_id"]],
            ).fetchone()
            if m["offer_id"]
            else None
        )
        # The slot went while this message was waiting.
        if offer and offer["status"] not in booking.LIVE:
            c.execute("update messages set status = 'dropped' where id = %s", [m["id"]])
            return True
        about = offer
        if m["vals"].get("appointment"):
            about = c.execute("select during, clinician_id from appointments where id = %s", [m["vals"]["appointment"]]).fetchone()
        vals = {"name": p["name"].split()[0]}
        local = now.astimezone(config.ZONE)
        if about:
            vals["doctor"] = c.execute("select * from clinicians where id = %s", [about["clinician_id"]]).fetchone()[
                f"name_{p['language']}"
            ]
            vals["when"] = texts.when(about["during"].lower.astimezone(config.ZONE), local, p["language"])
        expires = now + timedelta(seconds=offer["window_seconds"]) if offer else None
        if offer:
            vals["until"] = texts.until(expires.astimezone(config.ZONE), local, p["language"])
            if m["key"] == "offer_move":
                old = c.execute("select during from appointments where id = %s", [offer["old"]]).fetchone()
                vals["old"] = texts.when(old["during"].lower.astimezone(config.ZONE), local, p["language"]) if old else "-"
    in_window = bool(p["last_wrote_at"] and now - p["last_wrote_at"] < timedelta(hours=23, minutes=55))
    try:
        wa_id = whatsapp.send(
            whatsapp.compose(p["phone"], m["key"], p["language"], vals, m["offer_id"] or m["vals"].get("appointment"), in_window)
        )
    except (whatsapp.Unreachable, whatsapp.Refused) as e:
        last = isinstance(e, whatsapp.Refused) or m["attempts"] >= TRIES
        log.warning("message %s not sent: %s", m["id"], e)
        with pool.connection() as c:
            c.execute(
                "update messages set status = %s, error = %s, next_try_at = %s where id = %s",
                ["failed" if last else "queued", str(e), now + timedelta(seconds=min(config.MINUTE, 20) * 2 ** m["attempts"] / 4), m["id"]],
            )
            if last:
                undelivered(c, m, config.now())
        return True
    with pool.connection() as c:
        c.execute(
            "update messages set status = 'sent', wa_id = %s, body = %s where id = %s",
            [wa_id, texts.render(m["key"], p["language"], vals), m["id"]],
        )
        if offer and m["key"] != "tap":
            # The time to answer starts when the message has left, not when it was written.
            c.execute("select 1 from openings where id = %s for update", [offer["opening_id"]])
            if c.execute(
                "update offers set status = 'sent', sent_at = %s, expires_at = %s where id = %s and status = 'queued'",
                [now, expires, offer["id"]],
            ).rowcount:
                c.execute(
                    "update openings set next_action_at = greatest(%s, (select max(expires_at) from offers where opening_id = %s and status = 'sent')) where id = %s and status = 'open'",
                    [expires, offer["opening_id"], offer["opening_id"]],
                )
    return True


def undelivered(c, m: dict, now) -> None:
    if m["offer_id"]:
        if m["key"] != "tap":
            booking.end_offer(c, m["offer_id"], "undelivered", now)
    else:
        booking.alert(c, "undelivered", patient=m["patient_id"], detail=m["key"])


def advance_one(pool: ConnectionPool) -> bool:
    with pool.connection() as c:
        return booking.advance(c, config.now())


def forget(pool: ConnectionPool) -> None:
    """Old conversations are removed; who got which appointment stays."""
    with pool.connection() as c:
        c.execute("update messages set body = null, reading = null where created_at < now() - interval '30 days' and body is not null")
        c.execute("update alerts set detail = null where done_at < now() - interval '30 days' and detail is not null")


def loop(pool: ConnectionPool, stop: threading.Event) -> None:
    cleaned = 0.0
    while not stop.is_set():
        busy = False
        for job in (read_one, advance_one, send_one):
            try:
                busy |= job(pool)
            except Exception:  # one bad row must not stop the rest; its lease brings it back
                log.exception("%s failed", job.__name__)
                stop.wait(0.5)
        if time.monotonic() - cleaned > 3600 or not cleaned:
            forget(pool)
            cleaned = time.monotonic()
        if not busy:
            stop.wait(0.3)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    for name in ("WHATSAPP_URL", "WHATSAPP_PHONE_ID", "WHATSAPP_TOKEN", "AI_URL", "AI_MODEL"):
        config.need(name)
    stop = threading.Event()
    for s in (signal.SIGTERM, signal.SIGINT):
        signal.signal(s, lambda *_: stop.set())
    threads = int(os.environ.get("WORKER_THREADS", "4"))
    pool = open_pool(size=threads + 1)
    running = [threading.Thread(target=loop, args=(pool, stop)) for _ in range(threads)]
    for t in running:
        t.start()
    log.info("working with %s threads", threads)
    for t in running:
        t.join()
    pool.close()


if __name__ == "__main__":
    main()

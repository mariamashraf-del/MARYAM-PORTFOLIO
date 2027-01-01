"""Background work: mailbox, reading, comparing, sheet, letters, weekly report. Any number may run side by side.

All state and every timer live in PostgreSQL. A worker that stops leaves nothing behind but a lease that runs out.
"""

import logging
import os
import signal
import threading
from datetime import datetime
from zoneinfo import ZoneInfo

from psycopg_pool import ConnectionPool

from . import config, desk, intake, outside, report
from .db import note, open_pool

log = logging.getLogger("mizan.worker")
READ_TRIES = 3


def claim(pool: ConnectionPool, table: str, ready: str) -> dict | None:
    """Takes one row. A row whose worker died comes back when its lease runs out."""
    with pool.connection() as c:
        return c.execute(
            f"update {table} set locked_until = now() + interval '4 minutes', tries = tries + 1 where id = ("
            f"select id from {table} where {ready} and (locked_until is null or locked_until < now()) and run_at <= now() order by run_at, id limit 1 for update skip locked) returning *"
        ).fetchone()


def later(pool: ConnectionPool, table: str, row: dict, problem: str) -> None:
    wait = min(5 * 3 ** min(row["tries"] - 1, 6), 900) * float(os.environ.get("RETRY_FACTOR") or 1)
    with pool.connection() as c:
        c.execute(
            f"update {table} set locked_until = null, run_at = now() + make_interval(secs => %s), problem = %s where id = %s",
            [wait, problem, row["id"]],
        )


def one_reading(pool: ConnectionPool) -> bool:
    doc = claim(pool, "documents", "status = 'new'")
    if not doc:
        return False
    if doc["tries"] > READ_TRIES:  # something in this file breaks the reader every time
        with pool.connection() as c:
            c.execute(
                "update documents set status = 'read', problem = 'unreadable:gave_up', locked_until = null, tries = 0 where id = %s",
                [doc["id"]],
            )
            note(c, doc["id"], "unreadable", {"reason": "gave_up"})
        return True
    try:
        desk.read(pool, doc)
    except Exception as e:
        log.exception("reading %s", doc["id"])
        later(pool, "documents", doc, type(e).__name__)
    return True


def one_check(pool: ConnectionPool) -> bool:
    """If the ordering system is down, the invoice waits. Nothing is approved without it."""
    doc = claim(pool, "documents", "status = 'read'")
    if not doc:
        return False
    if doc["problem"] and not doc["problem"].startswith("unreadable"):
        doc["problem"] = None
    try:
        desk.check(pool, doc)
    except outside.Down as e:
        later(pool, "documents", doc, str(e))
    except Exception as e:
        log.exception("check %s", doc["id"])
        later(pool, "documents", doc, type(e).__name__)
    return True


def one_row(pool: ConnectionPool) -> bool:
    row = claim(pool, "sheet_rows", "sent_at is null")
    if not row:
        return False
    head = desk.SHEET_HEAD if row["tab"] == "Approved" else report.HEAD
    try:
        outside.write_rows(row["tab"], [(1, head), (row["row_no"], row["cells"])])
    except outside.Down as e:
        later(pool, "sheet_rows", row, str(e))
        return True
    with pool.connection() as c:  # not if the cells have changed in the meantime
        c.execute(
            "update sheet_rows set sent_at = case when cells = %s then now() end, locked_until = null, problem = null where id = %s",
            [desk._json(row["cells"]), row["id"]],
        )
    return True


def one_mail(pool: ConnectionPool) -> bool:
    """The same Message-ID on every try. If a mail does go out twice after a crash, mail programs can show it as one."""
    row = claim(pool, "mails", "sent_at is null")
    if not row:
        return False
    try:
        outside.send_mail(f"<mizan-{row['id']}@{os.environ['MAIL_ADDRESS'].split('@')[1]}>", row["recipient"], row["subject"], row["body"])
    except outside.Down as e:
        later(pool, "mails", row, str(e))
        return True
    with pool.connection() as c:
        c.execute("update mails set sent_at = now(), locked_until = null, problem = null where id = %s", [row["id"]])
        if row["document_id"]:
            note(c, row["document_id"], "mail_sent", {"to": row["recipient"]})
    return True


def fetch(pool: ConnectionPool) -> bool:
    try:
        return intake.fetch(pool)
    except outside.Down as e:
        log.warning("%s", e)
        return False


def weekly(pool: ConnectionPool) -> bool:
    with pool.connection() as c:
        week = report.due(datetime.now(ZoneInfo(config.TZ)))
        # Not for weeks before Mizan was started.
        if (
            week
            and c.execute(
                "select 1 from documents where (created_at at time zone %s)::date < %s::date + 7 limit 1", [config.TZ, week]
            ).fetchone()
        ):
            report.write(c, week)
    return False


def loop(pool: ConnectionPool, stop: threading.Event, work, pause: float) -> None:
    while not stop.is_set():
        try:
            busy = work(pool)
        except Exception:
            log.exception("loop")
            busy = False
        if not busy:
            stop.wait(pause)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    for name in (
        "ERP_URL",
        "ERP_TOKEN",
        "SHEETS_URL",
        "SHEET_ID",
        "IMAP_HOST",
        "SMTP_HOST",
        "MAIL_ADDRESS",
        "MAIL_USER",
        "MAIL_PASSWORD",
        "REPORT_TO",
        "TESSDATA_PREFIX",
    ):
        config.need(name)
    pool, stop = open_pool(size=8), threading.Event()
    for s in (signal.SIGTERM, signal.SIGINT):
        signal.signal(s, lambda *_: stop.set())
    jobs = [
        (fetch, float(os.environ.get("MAIL_EVERY_SECONDS") or 60)),
        (one_reading, 1),
        (one_check, 1),
        (one_row, 1),
        (one_mail, 1),
        (weekly, 600),
    ]
    threads = [threading.Thread(target=loop, args=(pool, stop, *j)) for j in jobs]
    for t in threads:
        t.start()
    log.info("ready")
    for t in threads:
        t.join()
    pool.close()


if __name__ == "__main__":
    main()

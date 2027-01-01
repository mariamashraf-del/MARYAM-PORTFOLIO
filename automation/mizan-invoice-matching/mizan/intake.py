"""Fetches invoices from the mailbox. It only reads: nothing is deleted or marked in the mailbox."""

import email.policy
import hashlib
import imaplib
import os
import ssl
from email.message import EmailMessage
from email.parser import BytesParser
from email.utils import parseaddr

from psycopg_pool import ConnectionPool

from .db import Conn, note
from .outside import Down

MAX_FILE, MAX_FILES, MAX_MAIL = 10_000_000, 10, 25_000_000
SUFFIXES = (".pdf", ".jpg", ".jpeg", ".png")


def add_file(c: Conn, came_from: str, file: bytes, name: str, message_id=None, sender=None, subject=None) -> int | None:
    """Saves one file. The same file from the same email is skipped, and from another one it is kept but not read again."""
    sha = hashlib.sha256(file).hexdigest()
    c.execute("select pg_advisory_xact_lock(4611, hashtext(%s))", [sha])
    first = c.execute(
        "select id from documents where sha256 = %s and status not in ('same_file', 'rejected', 'returned', 'filed') order by id limit 1",
        [sha],
    ).fetchone()
    row = c.execute(
        "insert into documents (status, came_from, file, sha256, file_name, message_id, sender, subject, same_as) values (%s, %s, %s, %s, %s, %s, %s, %s, %s)"
        " on conflict (message_id, sha256) do nothing returning id",
        ["same_file" if first else "new", came_from, file, sha, name[:200], message_id, sender, subject, first and first["id"]],
    ).fetchone()
    if row:
        note(
            c,
            row["id"],
            "same_file" if first else "received",
            {"sender": sender, "subject": subject, "file": name, "same_as": first and first["id"]},
        )
    return row and row["id"]


def files_of(message: EmailMessage) -> list[tuple[str, bytes]]:
    out = []
    for part in message.walk():
        name = part.get_filename() or ""
        if part.is_multipart() or not (name.lower().endswith(SUFFIXES) or part.get_content_type() == "application/pdf"):
            continue
        # Small pictures inside a mail are logos and signatures.
        data = part.get_payload(decode=True) or b""
        if part.get_content_maintype() == "image" and (part.get_content_disposition() != "attachment" or len(data) < 20_000):
            continue
        if 0 < len(data) <= MAX_FILE:
            out.append((name or "invoice.pdf", data))
    return out[:MAX_FILES]


def fetch(pool: ConnectionPool) -> bool:
    """One round. The last seen number is saved together with the files, so a crash in between loses nothing."""
    host, port, tls = os.environ["IMAP_HOST"], int(os.environ["IMAP_PORT"]), os.environ.get("MAIL_TLS", "true") == "true"
    try:
        box = (
            imaplib.IMAP4_SSL(host, port, timeout=20, ssl_context=ssl.create_default_context())
            if tls
            else imaplib.IMAP4(host, port, timeout=20)
        )
        with box:
            box.login(os.environ["MAIL_USER"], os.environ["MAIL_PASSWORD"])
            if box.select("INBOX", readonly=True)[0] != "OK":
                raise Down("mail: no inbox")
            validity = int((box.response("UIDVALIDITY")[1] or [b"0"])[0] or 0)
            with pool.connection() as c:
                if not c.execute("select pg_try_advisory_xact_lock(4612) ok").fetchone()["ok"]:
                    return False
                at = c.execute("select * from mailbox where name = 'INBOX'").fetchone()
                last = at["last_uid"] if at and at["validity"] == validity else 0
                uids = sorted(int(u) for u in box.uid("search", f"UID {last + 1}:*")[1][0].split() if int(u) > last)[:20]
                for uid in uids:
                    size = box.uid("fetch", str(uid), "(RFC822.SIZE)")[1][0]
                    if int(size.split(b"RFC822.SIZE ")[1].split(b")")[0].split()[0]) > MAX_MAIL:
                        note(c, None, "mail_too_big", {"uid": uid})
                        continue
                    raw = next(p[1] for p in box.uid("fetch", str(uid), "(BODY.PEEK[])")[1] if isinstance(p, tuple))
                    m = BytesParser(policy=email.policy.default).parsebytes(raw)
                    sender, subject = parseaddr(str(m.get("From", "")))[1][:200], str(m.get("Subject", ""))[:300]
                    message_id = str(m.get("Message-ID") or "") or hashlib.sha256(raw).hexdigest()
                    files = files_of(m)
                    for name, data in files:
                        add_file(c, "email", data, name, message_id, sender, subject)
                    if not files:
                        note(c, None, "mail_without_invoice", {"sender": sender, "subject": subject})
                if uids:
                    c.execute(
                        "insert into mailbox values ('INBOX', %s, %s) on conflict (name) do update set validity = excluded.validity, last_uid = excluded.last_uid",
                        [validity, uids[-1]],
                    )
                return bool(uids)
    except (OSError, imaplib.IMAP4.error) as e:
        raise Down(f"mail: {type(e).__name__}") from e

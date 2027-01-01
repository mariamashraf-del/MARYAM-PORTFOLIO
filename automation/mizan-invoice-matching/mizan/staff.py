"""People who work with invoices. To add one: docker compose run --rm app python -m mizan.staff add <login> <name> <clerk|manager>"""

import getpass
import hashlib
import hmac
import os
import sys

import psycopg


def hashed(password: str, salt: bytes | None = None) -> str:
    salt = salt or os.urandom(16)
    return salt.hex() + ":" + hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1).hex()


NOBODY = hashed("nobody")


def matches(password: str, stored: str | None) -> bool:
    """Takes as long for an unknown login as for a wrong password."""
    right = stored or NOBODY
    return hmac.compare_digest(hashed(password, bytes.fromhex(right.split(":")[0])), right) and stored is not None


def add(c, login: str, name: str, role: str, password: str) -> None:
    c.execute(
        "insert into staff (login, name, role, password) values (%s, %s, %s, %s) on conflict (login) do update set name = excluded.name, role = excluded.role, password = excluded.password, active = true",
        [login, name, role, hashed(password)],
    )


if __name__ == "__main__":
    if len(sys.argv) != 5 or sys.argv[1] != "add":
        raise SystemExit(__doc__)
    secret = getpass.getpass("Password (at least 10 characters): ")
    if len(secret) < 10:
        raise SystemExit("Too short.")
    with psycopg.connect(os.environ["OWNER_DATABASE_URL"]) as conn:
        add(conn, *sys.argv[2:5], secret)
    print("Saved.")

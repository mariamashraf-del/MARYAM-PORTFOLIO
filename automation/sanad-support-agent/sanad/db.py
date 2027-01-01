import json
import os
from pathlib import Path

import psycopg
from psycopg import sql
from psycopg.rows import dict_row
from psycopg.types.json import set_json_dumps
from psycopg_pool import ConnectionPool

set_json_dumps(lambda o: json.dumps(o, ensure_ascii=False))
Conn = psycopg.Connection
MIGRATIONS = Path(__file__).parent.parent / "migrations"


def open_pool(url: str | None = None, size: int = 10) -> ConnectionPool:
    pool = ConnectionPool(
        url or os.environ["DATABASE_URL"],
        min_size=1,
        max_size=size,
        kwargs={"row_factory": dict_row},
        open=False,
        check=ConnectionPool.check_connection,
    )
    pool.open(wait=True, timeout=30)
    return pool


def migrate(owner_url: str, app_password: str) -> list[str]:
    """Runs new files from migrations/ in order, each in its own transaction."""
    done = []
    with psycopg.connect(owner_url, autocommit=True) as c:
        c.execute("select pg_advisory_lock(4410)")
        if not c.execute("select 1 from pg_roles where rolname = 'sanad_app'").fetchone():
            c.execute("create role sanad_app login")
        c.execute(sql.SQL("alter role sanad_app password {}").format(sql.Literal(app_password)))
        c.execute("create table if not exists migrations (name text primary key, at timestamptz not null default now())")
        for f in sorted(MIGRATIONS.glob("*.sql")):
            with c.transaction():
                if c.execute("insert into migrations (name) values (%s) on conflict do nothing", [f.name]).rowcount:
                    c.execute(f.read_text())
                    done.append(f.name)
        # Separate from the migrations, so that new tables are never forgotten.
        c.execute(
            "grant usage on schema public to sanad_app; grant select, insert, update on all tables in schema public to sanad_app;"
            "grant usage on all sequences in schema public to sanad_app; grant delete on chats, login_codes, sections to sanad_app;"
            "revoke update on steps from sanad_app; revoke insert, update on migrations, staff from sanad_app"
        )
    return done


def note(c: Conn, chat, run, kind: str, name: str, detail: dict | None = None, tokens=(0, 0), ms: int = 0) -> None:
    """One line in the record of what happened."""
    c.execute(
        "insert into steps (chat_id, run_id, kind, name, detail, tokens_in, tokens_out, ms) values (%s, %s, %s, %s, %s, %s, %s, %s)",
        [chat, run, kind, name, json.dumps(detail or {}, ensure_ascii=False, default=str), *tokens, ms],
    )

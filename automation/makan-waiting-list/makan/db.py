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
        c.execute("select pg_advisory_lock(4210)")
        if not c.execute("select 1 from pg_roles where rolname = 'makan_app'").fetchone():
            c.execute("create role makan_app login")
        c.execute(sql.SQL("alter role makan_app password {}").format(sql.Literal(app_password)))
        c.execute("create table if not exists migrations (name text primary key, at timestamptz not null default now())")
        for f in sorted(MIGRATIONS.glob("*.sql")):
            with c.transaction():
                if c.execute("insert into migrations (name) values (%s) on conflict do nothing", [f.name]).rowcount:
                    c.execute(f.read_text())
                    done.append(f.name)
    return done

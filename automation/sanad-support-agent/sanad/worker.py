"""Background work: runs of the agent, agreed actions, tickets. Any number of these may run side by side.

All state and every timer live in PostgreSQL. A worker that stops leaves nothing behind but a lease that runs out.
"""

import logging
import os
import signal
import threading

import httpx
from psycopg_pool import ConnectionPool

from . import agent, config, knowledge, shop, texts
from .db import note, open_pool
from .model import ModelDown

log = logging.getLogger("sanad.worker")
RUN_TRIES, ACTION_TRIES, TICKET_TRIES = 4, 8, 10


def claim(pool: ConnectionPool, table: str, ready: str, key: str = "id", sets: str = "") -> dict | None:
    """Takes one row. A row whose worker died comes back when its lease runs out."""
    with pool.connection() as c:
        return c.execute(
            f"update {table} set locked_until = now() + interval '3 minutes', tries = tries + 1 {sets} where {key} = ("
            f"select {key} from {table} where {ready} and (locked_until is null or locked_until < now()) and run_at <= now() order by run_at limit 1 for update skip locked) returning *"
        ).fetchone()


def later(pool: ConnectionPool, table: str, key: str, row: dict, sets: str = "") -> None:
    wait = min(5 * 3 ** (row["tries"] - 1), 600) * float(os.environ.get("RETRY_FACTOR") or 1)
    with pool.connection() as c:
        c.execute(
            f"update {table} set locked_until = null, run_at = now() + make_interval(secs => %s) {sets} where {key} = %s", [wait, row[key]]
        )


def one_run(pool: ConnectionPool) -> bool:
    run = claim(pool, "runs", "status in ('queued', 'running')", sets=", status = 'running', claims = claims + 1")
    if not run:
        return False
    try:
        if run["tries"] <= RUN_TRIES:
            agent.Run(pool, run).work()
            return True
        problem = "gave_up"
    except (ModelDown, shop.Down, shop.Refused) as e:
        problem = f"{type(e).__name__}: {e}"
    except Exception:
        log.exception("run %s", run["id"])
        problem = "error"
    with pool.connection() as c:
        chat = c.execute("select * from chats where id = %s for no key update", [run["chat_id"]]).fetchone()
        if not chat:
            return True
        note(c, chat["id"], run["id"], "problem", problem, {"try": run["tries"]})
        if run["tries"] >= RUN_TRIES:
            agent.hand_over(c, chat, run["id"], "system_down", f"Sanad could not answer: {problem}")
            return True
    later(pool, "runs", "id", run, ", status = case when status = 'running' then 'queued' else status end")
    return True


def one_action(pool: ConnectionPool) -> bool:
    action = claim(pool, "actions", "status in ('ready', 'running')", sets=", status = 'running'")
    if not action:
        return False
    try:
        agent.execute(pool, action)
        return True
    except shop.Down as e:
        problem = str(e)
    except Exception:
        log.exception("action %s", action["id"])
        problem = "error"
    if action["tries"] < ACTION_TRIES:
        later(pool, "actions", "id", action)
        return True
    with pool.connection() as c:
        chat = c.execute("select * from chats where id = %s for no key update", [action["chat_id"]]).fetchone()
        c.execute(
            "update actions set status = 'failed', note = %s, finished_at = now(), locked_until = null where id = %s",
            [problem, action["id"]],
        )
        note(
            c,
            chat["id"],
            action["run_id"],
            "action",
            f"{action['tool']}: failed",
            {"problem": problem, "may_have_happened": bool(action["sent_at"])},
        )
        agent.say(c, chat["id"], "system", texts.say(chat["language"], "failed"), action=action["id"])
        agent.hand_over(
            c,
            chat,
            action["run_id"],
            "action_failed",
            f"{action['tool']} on order {action['order_id']} failed: {problem}. Check in the shop whether it happened.",
        )
    return True


def one_ticket(pool: ConnectionPool) -> bool:
    """Into the help desk the team uses already. The chat id is the key there, so sending twice makes one ticket."""
    t = claim(pool, "tickets", f"sent_at is null and tries < {TICKET_TRIES}", key="chat_id")
    if not t:
        return False
    try:
        r = httpx.post(
            f"{os.environ['HELPDESK_URL']}/tickets",
            json={"external_id": str(t["chat_id"]), "subject": t["subject"], "body": t["body"]},
            headers={"Authorization": f"Bearer {os.environ['HELPDESK_TOKEN']}"},
            timeout=10,
        )
        r.raise_for_status()
        number = str(r.json()["id"])
    except (httpx.HTTPError, ValueError, KeyError) as e:
        later(pool, "tickets", "chat_id", t, f", error = '{type(e).__name__}'")
        return True
    with pool.connection() as c:
        c.execute(
            "update tickets set external_id = %s, sent_at = now(), error = null, locked_until = null where chat_id = %s",
            [number, t["chat_id"]],
        )
    return True


def embed(pool: ConnectionPool) -> bool:
    try:
        with pool.connection() as c:
            return knowledge.embed_missing(c) > 0
    except (httpx.HTTPError, ValueError, KeyError) as e:
        log.warning("embedding failed: %s", type(e).__name__)
        return False


def forget(pool: ConnectionPool) -> bool:
    with pool.connection() as c:
        c.execute(
            "update chats set handled_by = 'closed' where handled_by = 'sanad' and touched_at < now() - interval '2 days' and not exists (select 1 from actions where chat_id = chats.id and status in ('awaiting_approval', 'ready', 'running'))"
        )
        c.execute(
            "delete from chats where handled_by = 'closed' and touched_at < now() - make_interval(days => %s)",
            [int(config.number("KEEP_CHATS_DAYS", 180))],
        )
        c.execute("delete from login_codes where expires_at < now() - interval '2 days'")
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
    for name in ("SHOP_URL", "SHOP_TOKEN", "HELPDESK_URL", "HELPDESK_TOKEN", "AI_URL", "AI_MODEL"):
        config.need(name)
    pool, stop = open_pool(size=8), threading.Event()
    for s in (signal.SIGTERM, signal.SIGINT):
        signal.signal(s, lambda *_: stop.set())
    jobs = [(one_run, 0.5)] * int(config.number("RUNS_AT_ONCE", 2)) + [(one_action, 0.5), (one_ticket, 2), (embed, 30), (forget, 3600)]
    threads = [threading.Thread(target=loop, args=(pool, stop, *j)) for j in jobs]
    for t in threads:
        t.start()
    log.info("ready")
    for t in threads:
        t.join()
    pool.close()


if __name__ == "__main__":
    main()

import hashlib
import hmac
import logging
import os
import re
import secrets
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated
from urllib.parse import urlsplit
from uuid import UUID

import httpx
import psycopg
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, StringConstraints

from . import agent, config, knowledge, policy, shop, staff, texts
from .db import migrate, note, open_pool

SECRET = config.need("SESSION_SECRET").encode()
HTTPS = os.environ.get("HTTPS") == "true"
STATIC = Path(__file__).parent / "static"
log = logging.getLogger("sanad.api")
logging.getLogger("httpx").setLevel(logging.WARNING)


@asynccontextmanager
async def life(app: FastAPI):
    if owner := os.environ.get("OWNER_DATABASE_URL"):
        migrate(owner, config.need("APP_DB_PASSWORD"))
        if config.DEMO:
            with psycopg.connect(owner) as c:
                staff.add(c, "omar", "عمر", "agent", config.need("DESK_PASSWORD"))
                staff.add(c, "salma", "سلمى", "lead", config.need("DESK_PASSWORD"))
    app.state.pool = open_pool()
    with app.state.pool.connection() as c:
        c.execute("select pg_advisory_xact_lock(4411)")
        knowledge.load(c)
    yield
    app.state.pool.close()


app = FastAPI(title="Sanad", lifespan=life, docs_url=None, redoc_url=None, openapi_url=None)
_hits: dict[str, deque] = defaultdict(deque)


def slow_down(key: str, most: int, seconds: int) -> None:
    """Kept in memory, per process. Put a shared limit in front if you run more than one."""
    now, q, most = time.monotonic(), _hits[key], most * (20 if config.DEMO else 1)
    while q and q[0] < now - seconds:
        q.popleft()
    if len(q) >= most:
        raise HTTPException(429, "too_many")
    q.append(now)
    if len(_hits) > 20_000:
        _hits.clear()


@app.middleware("http")
async def guard(req: Request, call_next):
    if req.method not in ("GET", "HEAD") and (origin := req.headers.get("origin")) and urlsplit(origin).netloc != req.headers.get("host"):
        return Response(status_code=403)
    if int(req.headers.get("content-length") or 0) > 20_000 or "chunked" in req.headers.get("transfer-encoding", ""):
        return Response(status_code=413)
    res = await call_next(req)
    res.headers["Content-Security-Policy"] = "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    res.headers["X-Content-Type-Options"] = "nosniff"
    res.headers["Referrer-Policy"] = "no-referrer"
    if req.url.path.startswith("/api"):
        res.headers["Cache-Control"] = "no-store"
    elif "woff2" not in req.url.path:
        res.headers["Cache-Control"] = "no-cache"
    return res


def _sign(value: str) -> str:
    return hmac.new(SECRET, value.encode(), hashlib.sha256).hexdigest()


def _cookie(res: Response, kind: str, who: str, hours: int) -> None:
    value = f"{who}|{int(time.time()) + hours * 3600}"
    res.set_cookie(f"sanad_{kind}", f"{value}|{_sign(kind + value)}", max_age=hours * 3600, httponly=True, samesite="strict", secure=HTTPS)


def _who(req: Request, kind: str) -> str:
    who, until, sign = [*(req.cookies.get(f"sanad_{kind}") or "").split("|"), "", "", ""][:3]
    if not hmac.compare_digest(sign.encode(), _sign(f"{kind}{who}|{until}").encode()) or int(until) < time.time():
        raise HTTPException(401)
    return who


def db(req: Request):
    with req.app.state.pool.connection() as c:
        yield c


Db = Annotated[psycopg.Connection, Depends(db, scope="function")]  # saved before the answer goes out, not after


def customer(req: Request) -> dict:
    ident, _, name = _who(req, "customer").partition("~")
    return {"id": ident, "name": bytes.fromhex(name).decode()}


def colleague(req: Request, c: Db) -> dict:
    row = c.execute("select id, login, name, role from staff where id = %s and active", [int(_who(req, "staff"))]).fetchone()
    if not row:
        raise HTTPException(401)
    return row


Customer, Colleague = Annotated[dict, Depends(customer)], Annotated[dict, Depends(colleague)]


@app.exception_handler(shop.Down)
def shop_down(_req, _e):
    return Response('{"detail":"shop_down"}', 503, media_type="application/json")


@app.get("/health")
def health(c: Db):
    c.execute("select 1")
    return {"ok": True}


# ---- customers ----
Phone = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^\+?\d{10,15}$")]


class AskCode(BaseModel):
    phone: Phone


class UseCode(AskCode):
    code: Annotated[str, StringConstraints(pattern=r"^\d{6}$")]


def _phone(p: str) -> str:
    p = p.lstrip("+")
    return "+20" + p[1:] if re.fullmatch(r"01\d{9}", p) else "+" + p


@app.post("/api/code")
def code(body: AskCode, req: Request, c: Db):
    """The answer is the same whether the number is known or not."""
    slow_down(f"code {req.client.host}", 20, 600)
    phone, new = _phone(body.phone), f"{secrets.randbelow(10**6):06d}"
    row = c.execute(
        "insert into login_codes (phone, code, expires_at) values (%s, %s, now() + interval '10 minutes') on conflict (phone) do update set code = excluded.code, tries = 0, expires_at = excluded.expires_at,"
        " sent = case when login_codes.day = current_date then login_codes.sent + 1 else 1 end, day = current_date"
        " where login_codes.expires_at < now() + make_interval(mins => 10, secs => -%s) and (login_codes.sent < %s or login_codes.day < current_date) returning phone",
        [phone, _sign(phone + new), 0 if config.DEMO else 60, 1000 if config.DEMO else 10],
    ).fetchone()
    if row and shop.customer_by_phone(phone):
        try:
            httpx.post(
                f"{os.environ['SMS_URL']}",
                json={"to": phone, "text": f"Seraj: {new}"},
                headers={"Authorization": f"Bearer {os.environ['SMS_TOKEN']}"},
                timeout=10,
            ).raise_for_status()
        except httpx.HTTPError as e:
            log.warning("code not sent: %s", type(e).__name__)
    return {"ok": True}


@app.post("/api/login")
def login(body: UseCode, req: Request, res: Response):
    slow_down(f"login {req.client.host}", 30, 600)
    phone = _phone(body.phone)
    with req.app.state.pool.connection() as c:  # saved before the answer, so a wrong try always counts
        row = c.execute(
            "update login_codes set tries = tries + 1 where phone = %s and expires_at > now() and tries < 5 returning code", [phone]
        ).fetchone()
    if not row or not hmac.compare_digest(row["code"], _sign(phone + body.code)) or not (who := shop.customer_by_phone(phone)):
        raise HTTPException(401, "wrong_code")
    with req.app.state.pool.connection() as c:
        c.execute("update login_codes set tries = 5 where phone = %s", [phone])
    _cookie(res, "customer", f"{who['id']}~{who['name'].encode().hex()}", 12)
    return {"ok": True}


@app.post("/api/logout")
def logout(res: Response):
    res.delete_cookie("sanad_customer")
    res.delete_cookie("sanad_staff")
    return {"ok": True}


@app.get("/api/orders")
def orders(me: Customer):
    return [
        {k: o.get(k) for k in ("id", "status", "placed_at", "delivered_at", "items", "refunds", "address")}
        for o in sorted(shop.orders(me["id"]), key=lambda o: o["placed_at"], reverse=True)
    ]


def _messages(c, chat_id, for_staff: bool) -> list[dict]:
    rows = c.execute(
        "select m.id, m.sender, m.body, m.sources, m.created_at at, s.name staff, a.id action, a.tool, a.args, a.amount, a.order_id, a.status, a.needs_approval"
        " from messages m left join staff s on s.id = m.staff_id left join actions a on a.id = m.action_id where m.chat_id = %s order by m.id",
        [chat_id],
    ).fetchall()
    for r in rows:
        r["action"] = (
            {k: r[k] for k in ("tool", "args", "amount", "order_id", "status", "needs_approval")} | {"id": r["action"]}
            if r["action"] and not r["body"]
            else None
        )
        for k in ("tool", "args", "amount", "order_id", "status", "needs_approval"):
            del r[k]
        if for_staff:
            r["sources"] = [{"title": s["title"]} for s in r["sources"]]
    return rows


@app.get("/api/chat")
def chat(me: Customer, c: Db):
    row = c.execute("select id, handled_by from chats where customer_id = %s and handled_by <> 'closed'", [me["id"]]).fetchone()
    base = {"name": me["name"], "stand_in": os.environ.get("AI_MODEL") == "stand-in"}
    if not row:
        return base | {"handled_by": "sanad", "messages": [], "thinking": False}
    busy = c.execute("select 1 from runs where chat_id = %s and status in ('queued', 'running')", [row["id"]]).fetchone()
    return base | {"handled_by": row["handled_by"], "messages": _messages(c, row["id"], False), "thinking": bool(busy)}


class Text(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1500)]


def _mine(c, me: dict) -> dict | None:
    return c.execute("select * from chats where customer_id = %s and handled_by <> 'closed' for no key update", [me["id"]]).fetchone()


@app.post("/api/chat")
def write(body: Text, me: Customer, c: Db):
    slow_down(f"write {me['id']}", 20, 300)
    c.execute(
        "insert into chats (customer_id, name) values (%s, %s) on conflict (customer_id) where handled_by <> 'closed' do nothing",
        [me["id"], me["name"]],
    )
    row = _mine(c, me)
    arabic, latin = len(re.findall(r"[\u0621-\u064a]", body.text)), len(re.findall(r"[a-zA-Z]", body.text))
    language = row["language"] if arabic + latin < 2 else "ar" if arabic * 2 >= latin else "en"
    c.execute("update chats set language = %s, touched_at = now() where id = %s", [language, row["id"]])
    message = agent.say(c, row["id"], "customer", body.text)
    if row["handled_by"] == "sanad":
        agent.drop_proposals(c, row)
        agent.enqueue(c, row["id"], message)
    return {"ok": True}


class Answer(BaseModel):
    yes: bool
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""


@app.post("/api/actions/{id}")
def confirm(id: int, body: Answer, me: Customer, c: Db):
    row = _mine(c, me)
    if not row or not agent.customer_says(c, row, id, body.yes):
        raise HTTPException(409, "not_open")
    return {"ok": True}


@app.post("/api/person")
def person(me: Customer, c: Db):
    """Always there, whatever the model thinks."""
    if row := _mine(c, me):
        agent.hand_over(c, row, None, "asked_for_person", "The customer pressed the button for a person.")
    return {"ok": bool(row)}


# ---- the desk ----
class SignIn(BaseModel):
    login: Annotated[str, StringConstraints(max_length=60)]
    password: Annotated[str, StringConstraints(max_length=200)]


@app.post("/api/desk/login")
def desk_login(body: SignIn, req: Request, res: Response, c: Db):
    slow_down(f"desk {req.client.host}", 20, 600)
    row = c.execute("select id, password from staff where login = %s and active", [body.login]).fetchone()
    if not staff.matches(body.password, row and row["password"]):
        raise HTTPException(401, "wrong_login")
    _cookie(res, "staff", str(row["id"]), 10)
    return {"ok": True}


@app.get("/api/desk")
def desk(who: Colleague, c: Db):
    waiting = c.execute(
        "select a.id, a.chat_id, a.tool, a.args, a.amount, a.order_id, a.why, a.created_at, h.name from actions a join chats h on h.id = a.chat_id where a.status = 'awaiting_approval' order by a.id"
    ).fetchall()
    for a in waiting:
        a["mine"] = policy.may_approve(who["role"], a["amount"])
    chats = c.execute(
        "select h.id, h.name, h.handled_by, h.handover_reason reason, h.touched_at, s.name staff, t.external_id ticket,"
        " (select body from messages where chat_id = h.id and body <> '' order by id desc limit 1) last,"
        " (select sender = 'customer' from messages where chat_id = h.id and body <> '' and sender <> 'system' order by id desc limit 1) unanswered"
        " from chats h left join staff s on s.id = h.staff_id left join tickets t on t.chat_id = h.id where h.touched_at > now() - interval '7 days' order by (h.handled_by = 'person') desc, h.touched_at desc limit 60"
    ).fetchall()
    today = c.execute(
        "select count(distinct chat_id) filter (where kind = 'model') chats, count(distinct chat_id) filter (where kind = 'handover') handed, count(*) filter (where kind = 'check' and name = 'refused') refused,"
        " coalesce(sum(tokens_in), 0) tokens_in, coalesce(sum(tokens_out), 0) tokens_out from steps where at >= date_trunc('day', now() at time zone %s) at time zone %s",
        [config.TZ, config.TZ],
    ).fetchone()
    today["cost"] = round(float(today["tokens_in"]) / 1e6 * config.PRICE_IN + float(today["tokens_out"]) / 1e6 * config.PRICE_OUT, 4)
    return {"me": who, "waiting": waiting, "chats": chats, "today": today, "model": os.environ.get("AI_MODEL")}


@app.get("/api/desk/chats/{id}")
def desk_chat(id: UUID, _: Colleague, c: Db):
    row = c.execute(
        "select h.id, h.name, h.handled_by, h.handover_reason reason, h.tokens, s.name staff, t.external_id ticket from chats h left join staff s on s.id = h.staff_id left join tickets t on t.chat_id = h.id where h.id = %s",
        [id],
    ).fetchone()
    if not row:
        raise HTTPException(404)
    steps = c.execute(
        "select id, at, kind, name, detail, tokens_in + tokens_out tokens, ms from steps where chat_id = %s order by id desc limit 200",
        [id],
    ).fetchall()[::-1]
    return row | {"messages": _messages(c, id, True), "steps": steps}


@app.post("/api/desk/actions/{id}")
def decide(id: int, body: Answer, who: Colleague, c: Db):
    found = c.execute("select chat_id from actions where id = %s", [id]).fetchone()
    if not found:
        raise HTTPException(404)
    row = c.execute("select * from chats where id = %s for no key update", [found["chat_id"]]).fetchone()
    a = c.execute("select * from actions where id = %s for update", [id]).fetchone()
    if a["status"] != "awaiting_approval":
        raise HTTPException(409, "already_decided")
    if not policy.may_approve(who["role"], a["amount"]):
        raise HTTPException(403, "lead_only")
    c.execute(
        "update actions set status = %s, decided_by = %s, note = %s, run_at = now(), finished_at = case when %s then null else now() end where id = %s",
        ["ready" if body.yes else "refused", who["id"], body.note, body.yes, id],
    )
    note(
        c, row["id"], a["run_id"], "colleague", "approved" if body.yes else "declined", {"by": who["name"], "note": body.note, "action": id}
    )
    if not body.yes:
        agent.say(c, row["id"], "system", texts.say(row["language"], "declined") + (f" {body.note}" if body.note else ""), staff=who["id"])
        c.execute("update chats set touched_at = now() where id = %s", [row["id"]])
    return {"ok": True}


def _open_chat(c, id: UUID) -> dict:
    row = c.execute("select * from chats where id = %s for no key update", [id]).fetchone()
    if not row or row["handled_by"] == "closed":
        raise HTTPException(409, "closed")
    return row


@app.post("/api/desk/chats/{id}/reply")
def reply(id: UUID, body: Text, who: Colleague, c: Db):
    """Writing takes the chat over, so that Sanad and a colleague never talk at the same time."""
    row = _open_chat(c, id)
    agent.hand_over(c, row, None, "taken_over", f"{who['name']} took the chat.")
    c.execute("update chats set staff_id = %s, touched_at = now() where id = %s", [who["id"], id])
    agent.say(c, id, "person", body.text, staff=who["id"])
    return {"ok": True}


@app.post("/api/desk/chats/{id}/give-back")
def give_back(id: UUID, who: Colleague, c: Db):
    row = _open_chat(c, id)
    if row["handled_by"] == "person":
        c.execute(
            "update chats set handled_by = 'sanad', staff_id = null, handover_reason = null, tokens = 0, touched_at = now() where id = %s",
            [id],
        )
        agent.say(c, id, "system", texts.say(row["language"], "back"), staff=who["id"])
        note(c, id, None, "colleague", "gave the chat back", {"by": who["name"]})
    return {"ok": True}


@app.post("/api/desk/chats/{id}/close")
def close(id: UUID, who: Colleague, c: Db):
    row = _open_chat(c, id)
    if c.execute("select 1 from actions where chat_id = %s and status in ('awaiting_approval', 'ready', 'running')", [id]).fetchone():
        raise HTTPException(409, "action_open")
    agent.hand_over(c, row, None, "taken_over", f"{who['name']} closed the chat.")
    c.execute("update chats set handled_by = 'closed', touched_at = now() where id = %s", [id])
    note(c, id, None, "colleague", "closed the chat", {"by": who["name"]})
    return {"ok": True}


@app.get("/")
def page():
    return FileResponse(STATIC / "index.html")


@app.get("/desk")
def desk_page():
    return FileResponse(STATIC / "desk.html")


app.mount("/", StaticFiles(directory=STATIC))

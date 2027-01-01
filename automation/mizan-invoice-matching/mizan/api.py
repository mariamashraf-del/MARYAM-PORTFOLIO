import hashlib
import hmac
import logging
import os
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal
from urllib.parse import quote, unquote, urlsplit

import psycopg
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, StringConstraints

from . import config, desk, finder, intake, matching, outside, report, staff, texts
from .db import migrate, note, open_pool

SECRET = config.need("SESSION_SECRET").encode()
HTTPS = os.environ.get("HTTPS") == "true"
STATIC = Path(__file__).parent / "static"
LARGEST = intake.MAX_FILE
logging.getLogger("httpx").setLevel(logging.WARNING)


@asynccontextmanager
async def life(app: FastAPI):
    if owner := os.environ.get("OWNER_DATABASE_URL"):
        migrate(owner, config.need("APP_DB_PASSWORD"))
        if config.DEMO:
            with psycopg.connect(owner) as c:
                staff.add(c, "hana", "هنا", "clerk", config.need("DESK_PASSWORD"))
                staff.add(c, "tarek", "طارق", "manager", config.need("DESK_PASSWORD"))
    app.state.pool = open_pool()
    yield
    app.state.pool.close()


app = FastAPI(title="Mizan", lifespan=life, docs_url=None, redoc_url=None, openapi_url=None)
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
async def doors(req: Request, call_next):
    if req.method not in ("GET", "HEAD") and (origin := req.headers.get("origin")) and urlsplit(origin).netloc != req.headers.get("host"):
        return Response(status_code=403)
    if int(req.headers.get("content-length") or 0) > (LARGEST if req.url.path == "/api/upload" else 20_000) or "chunked" in req.headers.get(
        "transfer-encoding", ""
    ):
        return Response(status_code=413)
    res = await call_next(req)
    res.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    )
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
    res.set_cookie(f"mizan_{kind}", f"{value}|{_sign(kind + value)}", max_age=hours * 3600, httponly=True, samesite="strict", secure=HTTPS)


def _who(req: Request, kind: str) -> str:
    who, until, sign = [*(req.cookies.get(f"mizan_{kind}") or "").split("|"), "", "", ""][:3]
    if not hmac.compare_digest(sign.encode(), _sign(f"{kind}{who}|{until}").encode()) or int(until) < time.time():
        raise HTTPException(401)
    return who


def db(req: Request):
    with req.app.state.pool.connection() as c:
        yield c


Db = Annotated[psycopg.Connection, Depends(db, scope="function")]  # saved before the answer goes out, not after


def signed_in(req: Request) -> dict:
    with req.app.state.pool.connection() as c:
        row = c.execute("select id, login, name, role from staff where id = %s and active", [int(_who(req, "staff"))]).fetchone()
    if not row:
        raise HTTPException(401)
    return row


Me = Annotated[dict, Depends(signed_in)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]


@app.exception_handler(desk.No)
def not_allowed(_req, e):
    return Response(f'{{"detail":"{e}"}}', 404 if str(e) == "not_found" else 409, media_type="application/json")


@app.exception_handler(outside.Down)
def service_down(_req, _e):
    return Response('{"detail":"service_down"}', 503, media_type="application/json")


@app.get("/health")
def health(c: Db):
    c.execute("select 1")
    return {"ok": True}


class Login(BaseModel):
    login: Text
    password: Annotated[str, StringConstraints(max_length=200)]


@app.post("/api/login")
def login(body: Login, req: Request, res: Response, c: Db):
    slow_down(f"login {req.client.host}", 10, 600)
    slow_down(f"login name {body.login}", 10, 600)
    row = c.execute("select id, password from staff where login = %s and active", [body.login]).fetchone()
    if not staff.matches(body.password, row and row["password"]):
        raise HTTPException(401, "wrong")
    _cookie(res, "staff", str(row["id"]), 10)
    return {"ok": True}


@app.post("/api/logout")
def logout(res: Response):
    res.delete_cookie("mizan_staff")
    return {"ok": True}


@app.get("/api/me")
def me(who: Me):
    return {"name": who["name"], "role": who["role"], "demo": config.DEMO, "address": os.environ.get("MAIL_ADDRESS")}


@app.get("/api/documents")
def documents(who: Me, c: Db):
    rows = c.execute(
        "select d.id, d.status, d.fields->'number'->>'value' number, d.supplier->>'name_ar' name_ar, d.supplier->>'name_en' name_en, d.sender, d.file_name, d.total::text, d.findings, d.created_at at, d.decided_by is null auto,"
        " d.problem, exists (select 1 from documents x where x.replaces = d.id) corrected, s.name decided_by from documents d left join staff s on s.id = d.decided_by order by d.status = 'needs_person' desc, d.id desc limit 300"
    ).fetchall()
    for r in rows:
        r["codes"], r["need"] = [x["code"] for x in r["findings"]], matching.who_can(r.pop("findings"))
        r["problem"] = bool(r["problem"])
    return rows


@app.get("/api/documents/{document}")
def one(document: int, who: Me, c: Db):
    d = c.execute(
        "select d.*, s.name decided_name, (select id from documents where replaces = d.id order by id desc limit 1) replaced_by from documents d left join staff s on s.id = d.decided_by where d.id = %s",
        [document],
    ).fetchone()
    if not d:
        raise HTTPException(404)
    pages = c.execute("select n, scanned, ratio, words from pages where document_id = %s order by n", [document]).fetchall()
    words = [[w.id, w.page, w.text, *(round(v, 4) for v in (w.x0, w.y0, w.x1, w.y1))] for w in finder.number_words(pages)]
    keep = (
        "id",
        "status",
        "came_from",
        "sender",
        "subject",
        "file_name",
        "same_as",
        "replaces",
        "replaced_by",
        "fields",
        "lines",
        "supplier",
        "order_data",
        "findings",
        "edited",
        "version",
        "decided_name",
        "decided_at",
        "reason",
        "created_at",
        "problem",
        "total",
    )
    d["total"] = str(d["total"]) if d["total"] is not None else None
    return {k: d[k] for k in keep} | {
        "need": matching.who_can(d["findings"]),
        "pages": [{k: p[k] for k in ("n", "scanned", "ratio")} for p in pages],
        "words": words,
        "sheet": c.execute("select row_no, sent_at from sheet_rows where tab = 'Approved' and key = %s", [str(document)]).fetchone(),
        "mails": c.execute("select recipient, subject, body, sent_at from mails where document_id = %s order by id", [document]).fetchall(),
        "events": c.execute(
            "select e.what, e.detail, e.at, s.name from events e left join staff s on s.id = e.staff_id where e.document_id = %s order by e.id",
            [document],
        ).fetchall(),
    }


@app.get("/api/documents/{document}/pages/{n}.png")
def page(document: int, n: int, who: Me, c: Db):
    row = c.execute("select image from pages where document_id = %s and n = %s", [document, n]).fetchone()
    if not row:
        raise HTTPException(404)
    return Response(bytes(row["image"]), media_type="image/png")


@app.get("/api/documents/{document}/file")
def original(document: int, who: Me, c: Db):
    """Always as a download. A file from outside never opens as a page of Mizan."""
    row = c.execute("select file, file_name from documents where id = %s", [document]).fetchone()
    if not row:
        raise HTTPException(404)
    return Response(
        bytes(row["file"]),
        media_type="application/octet-stream",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(row['file_name'])}"},
    )


class Versioned(BaseModel):
    version: int


class Correct(Versioned):
    name: Literal["number", "date", "order", "tax_no", "iban", "net", "tax", "total", "item", "quantity", "price", "amount"]
    line: int | None = None
    words: list[int] = []
    typed: Text | None = None


class Link(Versioned):
    line: int
    sku: Text


class Approve(Versioned):
    reason: Text = ""
    called: bool = False


class Ask(Versioned):
    subject: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=200)]
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=5000)]


class Close(Versioned):
    status: Literal["rejected", "filed"]
    reason: Text = ""


@app.post("/api/documents/{document}/correct")
def correct(document: int, body: Correct, who: Me, req: Request):
    if body.typed is None and not 0 < len(body.words) <= 40:
        raise HTTPException(422)
    desk.correct(req.app.state.pool, document, who, body.version, body.name, body.line, body.words, body.typed)
    return {"ok": True}


@app.post("/api/documents/{document}/link")
def link(document: int, body: Link, who: Me, req: Request):
    desk.link(req.app.state.pool, document, who, body.version, body.line, body.sku)
    return {"ok": True}


@app.post("/api/documents/{document}/approve")
def approve(document: int, body: Approve, who: Me, req: Request):
    desk.approve(req.app.state.pool, document, who, body.version, body.reason, body.called)
    return {"ok": True}


@app.get("/api/documents/{document}/letter")
def letter(document: int, who: Me, c: Db):
    d = c.execute("select * from documents where id = %s", [document]).fetchone()
    if not d or not d["supplier"]:
        raise HTTPException(409, "supplier_unknown")
    subject, body = texts.letter(d)
    return {"to": d["supplier"]["email"], "subject": subject, "body": body}


@app.post("/api/documents/{document}/ask")
def ask(document: int, body: Ask, who: Me, c: Db):
    desk.ask_supplier(c, document, who, body.version, body.subject, body.body)
    return {"ok": True}


@app.post("/api/documents/{document}/close")
def close(document: int, body: Close, who: Me, c: Db):
    desk.close(c, document, who, body.version, body.status, body.reason)
    return {"ok": True}


@app.post("/api/documents/{document}/reopen")
def reopen(document: int, who: Me, c: Db):
    desk.reopen(c, document, who)
    return {"ok": True}


@app.post("/api/upload")
async def upload(req: Request):
    """The file is the body, its name is in the header X-Name."""
    who = signed_in(req)
    slow_down(f"upload {who['id']}", 60, 600)
    file = await req.body()
    if not 0 < len(file) <= LARGEST:
        raise HTTPException(413)
    with req.app.state.pool.connection() as c:
        document = intake.add_file(c, "upload", file, unquote(req.headers.get("x-name", ""))[:200] or "upload")
        note(c, document, "uploaded", {}, who["id"])
    return {"id": document}


@app.get("/api/report")
def this_week(who: Me, c: Db):
    f = report.figures(c, report.week_of(report.today()))
    f |= {k: str(v) for k, v in f.items() if k.endswith("_egp")}
    return f | {
        "sent": c.execute("select created_at, sent_at from mails where week = %s order by id desc limit 1", [f["week"]]).fetchone(),
        "to": os.environ.get("REPORT_TO"),
    }


@app.post("/api/report")
def send_report(who: Me, c: Db):
    report.write(c, report.week_of(report.today()), again=True)
    return {"ok": True}


@app.get("/")
def home():
    return FileResponse(STATIC / "index.html")


app.mount("/", StaticFiles(directory=STATIC))

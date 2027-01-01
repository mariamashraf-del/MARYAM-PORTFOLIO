"""Everything around Mizan, simulated: the ordering system, a Google sheet, the suppliers' mailboxes, and a stand-in for the model.

The sheet answers like the part of the Google Sheets API that Mizan uses. None of this is needed for real use.
"""

import email.policy
import imaplib
import json
import os
import re
import smtplib
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from email.message import EmailMessage
from email.parser import BytesParser
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).parent.parent
DATA = json.loads((ROOT / "samples/data.json").read_text())
MAIL, INBOX = os.environ.get("MAIL_HOST", "mail"), os.environ.get("MAIL_ADDRESS", "")
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
state: dict = {"sheet": {}, "down": set(), "calls": {"erp": 0, "sheet": 0, "ai": 0}, "script": None, "orders": {}}


def door(name: str, token: str | None, given: str | None) -> None:
    state["calls"][name] += 1
    if name in state["down"]:
        raise HTTPException(503)
    if given != f"Bearer {token}":
        raise HTTPException(401)


@app.get("/erp/orders/{order}")
def order(order: str, authorization: str | None = Header(None)):
    door("erp", os.environ["ERP_TOKEN"], authorization)
    o = (DATA["orders"] | state["orders"]).get(order)
    if not o:
        raise HTTPException(404)
    lines = [
        {"sku": s, "name_en": DATA["items"][s][0], "name_ar": DATA["items"][s][1], "quantity": str(q), "price": p, "received": str(r)}
        for (s, q, p), r in zip(o["lines"], o["received"], strict=True)
    ]
    return {"id": order, "supplier": o["supplier"], "ordered": o["ordered"], "lines": lines}


@app.get("/erp/suppliers")
def suppliers(authorization: str | None = Header(None)):
    door("erp", os.environ["ERP_TOKEN"], authorization)
    return [{"id": k} | v for k, v in DATA["suppliers"].items()]


@app.post("/sheets/v4/spreadsheets/{sheet}/values:batchUpdate")
async def sheet_update(sheet: str, req: Request, authorization: str | None = Header(None)):
    door("sheet", os.environ["SHEETS_TOKEN"], authorization)
    body = await req.json()
    for part in body["data"]:
        tab, row = re.fullmatch(r"(\w+)!A(\d+)", part["range"]).groups()
        state["sheet"].setdefault(tab, {})[int(row)] = part["values"][0]
    return {"spreadsheetId": sheet, "totalUpdatedRows": len(body["data"])}


@app.post("/v1/chat/completions")
async def model(req: Request):
    """Not a model. It knows the wording of one friendly bakery, to show what happens with an unplanned layout."""
    state["calls"]["ai"] += 1
    if "ai" in state["down"]:
        raise HTTPException(503)
    text = (await req.json())["messages"][-1]["content"]
    if state["script"] is not None:
        answer = state["script"]
    else:

        def mark(pattern):
            found = re.search(pattern, text)
            return int(found[1]) if found else None

        rows = re.findall(r"^[^\[\n]+\|  \[(\d+)\]\S+  \|  \[(\d+)\]\S+  \|  \[(\d+)\]\S+$", text, re.M)
        answer = {
            "number": mark(r"no\. \[(\d+)\]"),
            "date": mark(r"no\. \[\d+\]\S+ \[(\d+)\]"),
            "net": mark(r"goodies.*?\[(\d+)\]"),
            "tax": mark(r"share.*?\[(\d+)\]"),
            "total": mark(r"love to get.*?\[(\d+)\]"),
            "lines": [dict(zip(("quantity", "price", "amount"), map(int, r), strict=True)) for r in rows],
        }
    return {"choices": [{"message": {"content": json.dumps(answer)}}], "usage": {"total_tokens": 0}}


def post(file: bytes, name: str, sender: str, subject: str, message_id: str | None = None) -> None:
    m = EmailMessage()
    m["From"], m["To"], m["Subject"], m["Message-ID"] = sender, INBOX, subject, message_id or f"<{uuid.uuid4()}@demo.example>"
    m.set_content("Please find our invoice attached.\n")
    m.add_attachment(file, maintype="application", subtype="pdf", filename=name)
    with smtplib.SMTP(MAIL, 3025, timeout=10) as s:
        s.send_message(m)


@app.get("/state")
def everything():
    docs = [
        {
            "n": i,
            "file": d["file"],
            "about": d["about"],
            "supplier": DATA["suppliers"][d["supplier"]]["name_ar"],
            "supplier_en": DATA["suppliers"][d["supplier"]]["name_en"],
        }
        for i, d in enumerate(DATA["documents"])
    ]
    return {
        "documents": docs,
        "sheet": {t: [r[k] for k in sorted(r)] for t, r in state["sheet"].items()},
        "down": sorted(state["down"]),
        "calls": state["calls"],
    }


@app.post("/send/{n}")
def send(n: int):
    if not 0 <= n < len(DATA["documents"]):
        raise HTTPException(404)
    d = DATA["documents"][n]
    post(
        (ROOT / f"samples/{d['file']}.pdf").read_bytes(),
        f"{d['file']}.pdf",
        d.get("sender") or DATA["suppliers"][d["supplier"]]["email"],
        f"Invoice {d.get('number', '')}".strip(),
    )
    return {"ok": True}


@app.get("/file/{n}")
def file(n: int):
    if not 0 <= n < len(DATA["documents"]):
        raise HTTPException(404)
    return FileResponse(ROOT / f"samples/{DATA['documents'][n]['file']}.pdf", media_type="application/pdf")


@app.get("/letters")
def letters():
    """What the suppliers and the manager have received."""

    def box_of(who: str) -> list[dict]:
        out = []
        try:
            with imaplib.IMAP4(MAIL, 3143, timeout=10) as box:
                box.login(who, "x")
                box.select("INBOX", readonly=True)
                for uid in box.uid("search", "ALL")[1][0].split()[-10:]:
                    raw = next(p[1] for p in box.uid("fetch", uid, "(BODY.PEEK[])")[1] if isinstance(p, tuple))
                    m = BytesParser(policy=email.policy.default).parsebytes(raw)
                    out.append(
                        {
                            "id": str(m["Message-ID"]),
                            "to": str(m["To"]),
                            "subject": str(m["Subject"]),
                            "body": m.get_body(("plain",)).get_content(),
                        }
                    )
        except (OSError, imaplib.IMAP4.error, StopIteration):
            return out
        return out

    people = [s["email"] for s in DATA["suppliers"].values()] + [os.environ["REPORT_TO"]]
    with ThreadPoolExecutor(len(people)) as pool:
        return [m for box in pool.map(box_of, people) for m in box]


@app.post("/control")
async def control(req: Request):
    """For the tests and the demo: services that fail, scripted answers, extra orders."""
    body = await req.json()
    if "down" in body:
        state["down"] = set(body["down"])
    if "script" in body:
        state["script"] = body["script"]
    if "orders" in body:
        state["orders"] |= body["orders"]
    return {"ok": True}


@app.get("/health")
def health():
    return {"ok": True, "at": time.time()}


@app.get("/")
def home():
    return FileResponse(Path(__file__).parent / "static/index.html")


app.mount("/", StaticFiles(directory=Path(__file__).parent / "static"))

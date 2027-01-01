"""Plays WhatsApp for the demo: patients' phones, receipts and failures, with the rules that matter from the real service."""

import hashlib
import hmac
import json
import os
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Literal

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from makan.demo import PHONES
from makan.texts import BUTTONS, TEXTS, WITH_BUTTONS

from .reader import read

HOOK = os.environ["MAKAN_URL"] + "/hooks/whatsapp"
SECRET, TOKEN, PHONE_ID = (os.environ[k] for k in ("WHATSAPP_APP_SECRET", "WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID"))
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
lock = threading.Lock()
chats: dict[str, list[dict]] = {p: [] for p, _ in PHONES}
wrote: dict[str, float] = {}
faults = {"whatsapp": "works", "reader": "works"}
run, count = os.urandom(4).hex(), 0
crowd = ThreadPoolExecutor(16)


def number() -> str:
    global count
    with lock:
        count += 1
        return f"wamid.sim.{run}.{count}"


def post_hook(value: dict) -> int:
    body = json.dumps(
        {
            "object": "whatsapp_business_account",
            "entry": [
                {
                    "id": "0",
                    "changes": [
                        {
                            "field": "messages",
                            "value": {"messaging_product": "whatsapp", "metadata": {"phone_number_id": PHONE_ID}, **value},
                        }
                    ],
                }
            ],
        }
    ).encode()
    mark = "sha256=" + hmac.new(SECRET.encode(), body, hashlib.sha256).hexdigest()
    for wait in (0, 0.5, 1, 2):  # WhatsApp also tries again
        time.sleep(wait)
        try:
            r = httpx.post(HOOK, content=body, headers={"X-Hub-Signature-256": mark, "Content-Type": "application/json"}, timeout=10)
            if r.status_code >= 400:
                print("Makan answered a webhook with", r.status_code, flush=True)
            if r.status_code < 500:
                return r.status_code
        except httpx.HTTPError:
            pass
    return 0


def refuse(text: str):
    return JSONResponse({"error": {"message": text, "code": 100}}, 400)


@app.post("/v1/{phone_id}/messages")
async def message(phone_id: str, req: Request):
    if faults["whatsapp"] == "down":
        return JSONResponse({"error": {"message": "Service unavailable"}}, 503)
    if req.headers.get("authorization") != f"Bearer {TOKEN}" or phone_id != PHONE_ID:
        return JSONResponse({"error": {"message": "Invalid token"}}, 401)
    m = await req.json()
    phone, kind, buttons = "+" + str(m.get("to")), m.get("type"), []
    if kind == "template":
        t = m["template"]
        key, lang = t["name"].removeprefix("makan_"), t["language"]["code"]
        parts = {c["type"] + str(c.get("index", "")): c["parameters"] for c in t.get("components", [])}
        vals = [p["text"] for p in parts.get("body", [])]
        names = re.findall(r"{(\w+)}", TEXTS.get(key, {}).get(lang, ""))
        if key not in TEXTS or len(vals) != len(re.findall(r"{(\w+)}", TEXTS[key]["ar"])) or any(not v or "\n" in v for v in vals):
            return refuse("The template does not exist or has other parameters")
        by_name = dict(zip(re.findall(r"{(\w+)}", TEXTS[key]["ar"]), vals, strict=True))
        body = TEXTS[key][lang].format(**{n: by_name[n] for n in names})
        buttons = [
            {"id": parts[f"button{i}"][0]["payload"], "title": BUTTONS[b][lang], "template": True}
            for i, b in enumerate(WITH_BUTTONS.get(key, ()))
        ]
    else:
        if time.time() - wrote.get(phone, 0) > 86_400:
            return refuse("More than 24 hours have passed since the customer last replied")
        if kind == "text":
            body = m["text"]["body"]
        else:
            body = m["interactive"]["body"]["text"]
            buttons = [{"id": b["reply"]["id"], "title": b["reply"]["title"]} for b in m["interactive"]["action"]["buttons"]]
            if len(buttons) > 3 or any(len(b["title"]) > 20 for b in buttons):
                return refuse("Too many buttons, or a title is too long")
    wa_id, lost = number(), faults["whatsapp"] == "lost"
    if not lost:
        chats.setdefault(phone, []).append({"id": wa_id, "from": "clinic", "text": body, "buttons": buttons, "at": time.time()})
    status = {
        "id": wa_id,
        "status": "failed" if lost else "delivered",
        "recipient_id": phone[1:],
        **({"errors": [{"code": 131026, "title": "Message undeliverable"}]} if lost else {}),
    }
    threading.Timer(0.4, post_hook, [{"statuses": [status]}]).start()
    return {"messaging_product": "whatsapp", "messages": [{"id": wa_id}]}


class Reply(BaseModel):
    phone: str
    text: str | None = Field(None, max_length=1000)
    button: str | None = None
    kind: str | None = None  # a voice note, a photo
    repeat: int = Field(1, ge=1, le=5)  # WhatsApp may deliver a webhook more than once


@app.post("/api/reply")
def reply(r: Reply) -> dict:
    if r.phone not in chats:
        raise HTTPException(404)
    wa_id, b = number(), next((b for m in chats[r.phone] for b in m.get("buttons", []) if b["id"] == r.button), None)
    if r.button and not b:
        raise HTTPException(422, "This phone has no such button")
    wrote[r.phone] = time.time()
    chats[r.phone].append({"id": wa_id, "from": "patient", "text": b["title"] if b else r.text or f"[{r.kind}]", "at": time.time()})
    m = {"id": wa_id, "from": r.phone[1:], "timestamp": str(int(time.time()))}
    if b:
        m |= (
            {"type": "button", "button": {"payload": b["id"], "text": b["title"]}}
            if b.get("template")
            else {"type": "interactive", "interactive": {"type": "button_reply", "button_reply": {"id": b["id"], "title": b["title"]}}}
        )
    else:
        m |= {"type": r.kind, r.kind: {"id": "1"}} if r.kind else {"type": "text", "text": {"body": r.text or ""}}
    return {"status": [post_hook({"messages": [m]}) for _ in range(r.repeat)][-1]}


def waiting_offers() -> dict[str, str]:
    """Phones where the last message still asks for a yes."""
    out = {}
    for p, chat in chats.items():
        if chat and chat[-1]["from"] == "clinic":
            for b in chat[-1]["buttons"]:
                if b["id"].startswith("yes:"):
                    out[p] = b["id"]
    return out


@app.post("/api/everyone")
def everyone() -> dict:
    """All phones with an open offer say yes in the same instant."""
    ready = waiting_offers()
    start = threading.Barrier(len(ready)) if ready else None

    def one(item):
        start.wait()
        return reply(Reply(phone=item[0], button=item[1]))

    return {"asked": len(ready), "answers": list(crowd.map(one, ready.items())) if len(ready) <= 16 else []}


class Faults(BaseModel):
    whatsapp: Literal["works", "down", "lost"] = "works"
    reader: Literal["works", "down", "nonsense", "yes_to_all"] = "works"


@app.post("/api/faults")
def set_faults(f: Faults) -> dict:
    faults.update(f.model_dump())
    return faults


@app.get("/api/state")
def state() -> dict:
    return {
        "faults": faults,
        "phones": [{"phone": p, "name": n, "chat": chats[p][-12:]} for p, n in PHONES],
        "open_offers": len(waiting_offers()),
    }


@app.post("/ai/chat/completions")
async def ai(req: Request):
    if faults["reader"] == "down":
        return JSONResponse({"error": "overloaded"}, 503)
    text = json.loads((await req.json())["messages"][-1]["content"])["text"]
    answer = {"nonsense": "Of course! I booked it for them.", "yes_to_all": '{"intent": "accept", "confidence": 0.99}'}.get(
        faults["reader"]
    ) or json.dumps(read(text))
    return {"choices": [{"message": {"role": "assistant", "content": answer}}]}


app.mount("/", StaticFiles(directory=Path(__file__).parent / "static", html=True))

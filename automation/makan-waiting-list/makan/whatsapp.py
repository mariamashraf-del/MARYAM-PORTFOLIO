"""WhatsApp Cloud API: checking and reading webhooks, writing and sending messages."""

import hashlib
import hmac
import os
import re

import httpx

from .texts import BUTTONS, WITH_BUTTONS, order_of, render


class Refused(Exception):
    """WhatsApp will never accept this message, so trying again is pointless."""


class Unreachable(Exception):
    """Worth trying again."""


def signed(body: bytes, header: str | None, secret: str) -> bool:
    return hmac.compare_digest("sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest(), header or "")


def parse(hook: dict, phone_id: str) -> tuple[list[dict], list[dict]]:
    """Returns (messages, receipts). What doesn't look right is left out."""
    messages, receipts = [], []
    for entry in hook.get("entry") or []:
        for change in entry.get("changes") or []:
            v = change.get("value") or {}
            if (v.get("metadata") or {}).get("phone_number_id") != phone_id:
                continue
            for s in v.get("statuses") or []:
                if s.get("id") and s.get("status") in ("delivered", "read", "failed"):
                    receipts.append(
                        {
                            "wa_id": s["id"],
                            "status": s["status"],
                            "error": str(((s.get("errors") or [{}])[0]).get("title") or "")[:200] or None,
                        }
                    )
            for m in v.get("messages") or []:
                phone = "+" + str(m.get("from", ""))
                if not m.get("id") or not re.fullmatch(r"\+\d{8,15}", phone):
                    continue
                out = {"wa_id": m["id"], "phone": phone, "kind": "text", "body": None, "vals": {}}
                # Buttons of templates arrive as "button", others as "interactive".
                payload = (m.get("button") or {}).get("payload") or ((m.get("interactive") or {}).get("button_reply") or {}).get("id")
                if m.get("type") == "text":
                    out["body"] = str((m.get("text") or {}).get("body") or "")[:2000]
                elif payload and (hit := re.fullmatch(r"(yes|no|cancel|keep):(\d{1,18})", payload)):
                    out |= {"kind": "button", "vals": {"action": hit[1], "id": hit[2]}}
                else:
                    kind = re.sub(r"\W", "", str(m.get("type")))[:20]
                    out["kind"] = kind if kind not in ("", "text", "button", "interactive") else "other"
                messages.append(out)
    return messages, receipts


def compose(phone: str, key: str, lang: str, vals: dict, ref: int | None, in_window: bool) -> dict:
    """Free text within 24 hours of the patient's last message, an approved template otherwise."""
    buttons = [(f"{b}:{ref}", BUTTONS[b][lang]) for b in WITH_BUTTONS.get(key, ())]
    base = {"messaging_product": "whatsapp", "to": phone.lstrip("+")}
    if not in_window:
        parts = [{"type": "body", "parameters": [{"type": "text", "text": str(vals[n])} for n in order_of(key)]}] if order_of(key) else []
        parts += [
            {"type": "button", "sub_type": "quick_reply", "index": str(i), "parameters": [{"type": "payload", "payload": p}]}
            for i, (p, _) in enumerate(buttons)
        ]
        return base | {"type": "template", "template": {"name": f"makan_{key}", "language": {"code": lang}, "components": parts}}
    body = render(key, lang, vals)
    if not buttons:
        return base | {"type": "text", "text": {"body": body}}
    return base | {
        "type": "interactive",
        "interactive": {
            "type": "button",
            "body": {"text": body},
            "action": {"buttons": [{"type": "reply", "reply": {"id": p, "title": t}} for p, t in buttons]},
        },
    }


def send(message: dict) -> str:
    try:
        r = httpx.post(
            f"{os.environ['WHATSAPP_URL']}/{os.environ['WHATSAPP_PHONE_ID']}/messages",
            json=message,
            headers={"Authorization": f"Bearer {os.environ['WHATSAPP_TOKEN']}"},
            timeout=15,
        )
    except httpx.HTTPError as e:
        raise Unreachable(type(e).__name__) from e
    if r.status_code == 429 or r.status_code >= 500:
        raise Unreachable(f"status {r.status_code}")
    if r.status_code >= 400:
        raise Refused(f"status {r.status_code}: {r.text[:200]}")
    try:
        return r.json()["messages"][0]["id"]
    except (ValueError, KeyError, IndexError, TypeError) as e:
        raise Refused("An answer without a message number.") from e

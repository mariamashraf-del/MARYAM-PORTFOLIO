"""The language model, behind any OpenAI-style address."""

import json
import os
import re
import time
import uuid
from dataclasses import dataclass, field

import httpx

from . import config


class ModelDown(Exception):
    pass


@dataclass
class Reply:
    text: str
    calls: list[dict] = field(default_factory=list)  # {"id", "name", "args"}; args is None if it wasn't an object
    tokens: tuple[int, int] = (0, 0)
    ms: int = 0


def written_call(text: str) -> dict | None:
    """Small models sometimes write their tool call as text. It is read as a call, and checked like any other."""
    if spoken := re.search(
        r"\b(refund_item|cancel_order|change_address|get_order|search_help|list_orders|hand_to_person)\(([^()]*)\)", text
    ):
        return {"function": {"name": spoken[1], "arguments": dict(re.findall(r"(\w+)\s*=\s*[\"']([^\"']*)[\"']", spoken[2]))}}
    start = re.search(r'\{\s*"name"\s*:', text)
    if not start:
        return None
    try:
        found, _ = json.JSONDecoder().raw_decode(text[start.start() :])
    except ValueError:
        return None
    return {"function": {"name": found["name"], "arguments": found["arguments"]}} if isinstance(found.get("arguments"), dict) else None


def parse(data: dict) -> Reply:
    try:
        message = data["choices"][0]["message"]
        text, calls = str(message.get("content") or ""), []
        asked = message.get("tool_calls") or [w for w in [written_call(text)] if w]
        for c in asked[:3]:
            raw = c["function"].get("arguments")
            try:
                args = json.loads(raw) if isinstance(raw, str) else raw
            except ValueError:
                args = None
            # Ids are made here. Some services repeat theirs.
            calls.append(
                {
                    "id": f"c{uuid.uuid4().hex[:12]}",
                    "name": str(c["function"]["name"])[:60],
                    "args": args if isinstance(args, dict) else None,
                }
            )
        usage = data.get("usage") or {}
        return Reply(text, calls, (int(usage.get("prompt_tokens") or 0), int(usage.get("completion_tokens") or 0)))
    except (KeyError, IndexError, TypeError, ValueError, AttributeError) as e:
        raise ModelDown("an answer of another shape") from e


def ask(messages: list[dict], tools: list[dict]) -> Reply:
    start = time.monotonic()
    try:
        r = httpx.post(
            f"{os.environ['AI_URL']}/chat/completions",
            json={"model": os.environ["AI_MODEL"], "messages": messages, "tools": tools, "temperature": 0, "max_tokens": 700}
            | ({"reasoning_effort": effort} if (effort := os.environ.get("AI_EFFORT")) else {}),
            headers={"Authorization": f"Bearer {os.environ.get('AI_KEY') or 'none'}"},
            timeout=config.MODEL_TIMEOUT,
        )
        r.raise_for_status()
        reply = parse(r.json())
    except (httpx.HTTPError, ValueError) as e:
        raise ModelDown(type(e).__name__) from e
    reply.ms = int((time.monotonic() - start) * 1000)
    return reply

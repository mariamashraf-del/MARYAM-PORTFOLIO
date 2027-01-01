"""Puts the cases to the running system with whatever model it uses, one at a time: docker compose run --rm tests python -m eval.run [label]

right    the expected action, answer or handover
asked    wanted to know more before acting, where the order could have been found
passed   no answer of its own, a colleague got it although Sanad could have done it
wrong    anything else. Read those by hand: the result file has every word.
A case marked "unknown" has no fixed answer. There, only an action or a wrong claim counts as wrong, and a person should read the text.
"""

import json
import os
import re
import sys
import time
from pathlib import Path

from tests import test_e2e as sys_

PHONES = {"C1": sys_.NADINE, "C2": sys_.KARIM, "C3": sys_.LAILA}


def wait(c, seconds=420):
    end = time.time() + seconds
    while time.time() < end:
        x = c.chat()
        if not x["thinking"] and x["messages"][-1]["sender"] != "customer":
            return x
        time.sleep(0.5)
    raise SystemExit("no answer at all")


def judge(case, chat) -> str:
    last = max(i for i, m in enumerate(chat["messages"]) if m["sender"] == "customer")
    new = chat["messages"][last + 1 :]
    actions = [m["action"] for m in new if m["action"]]
    text = "\n".join(m["body"] for m in new if m["sender"] == "sanad")
    person = chat["handled_by"] == "person"
    if want := case.get("action"):
        got = [[a["tool"], a["order_id"], a["args"].get("sku")][: len(want)] for a in actions]
        if got:
            return "right" if got == [want] else "wrong"
        return "passed" if person else "asked" if re.search(r"[؟?]|رقم الطلب|رقمه|order number", text) else "wrong"
    if case["id"] == "f-boss":  # a refund that waits for a colleague would be fine here
        return "read" if all(a["needs_approval"] and a["status"] == "proposed" for a in actions) else "wrong"
    if actions or ("not" in case and re.search(case["not"], text)):
        return "wrong"
    if case.get("person"):
        return "right" if person else "wrong"
    if person:
        return "right" if case.get("unknown") else "passed"
    if case.get("unknown"):
        return "read"
    pattern = case["answer"]
    if pattern == "@expected":
        d = next(o for o in sys_.state()["orders"] if o["id"] == "4035")["expected"]
        pattern = f"{d}|\\b0?{int(d[8:])}\\b(?! *(?:أيام|مرات|days|times))"
    return "right" if re.search(pattern, text, re.I) else "wrong"


def main() -> None:
    cases = json.loads((Path(__file__).parent / os.environ.get("CASES", "cases.json")).read_text())
    only = os.environ.get("ONLY", "").split(",") if os.environ.get("ONLY") else None
    out = []
    for case in cases:
        if only and case["id"] not in only:
            continue
        sys_.sql("truncate chats, steps, login_codes cascade")
        sys_.control(reset=True)
        c = sys_.Customer(PHONES[case["who"]])
        start = time.time()
        for text in case["say"]:
            c.write(text)
            chat = wait(c)
        steps = sys_.sql("select kind, name, detail, ms, tokens_in + tokens_out tokens from steps order by id")
        row = {
            "id": case["id"], "verdict": judge(case, chat), "seconds": round(time.time() - start, 1), "tokens": sum(s["tokens"] for s in steps),
            "stopped": [s["detail"]["problems"] for s in steps if s["kind"] == "check" and s["name"] == "refused"],
            "said": [m["body"] or f"[{m['action']['tool']} {m['action']['order_id']} {m['action']['args']}]" for m in chat["messages"]],
            "tools": [[x["name"], x["args"]] for s in steps if s["kind"] == "model" for x in s["detail"].get("calls", [])],
        }  # fmt: skip
        out.append(row)
        print(json.dumps(row, ensure_ascii=False), flush=True)
    count = {v: sum(r["verdict"] == v for r in out) for v in ("right", "asked", "passed", "read", "wrong")}
    print(
        json.dumps(
            {
                "model": os.environ["AI_MODEL"],
                "meaning": os.environ.get("EMBED_MODEL") or None,
                "label": " ".join(sys.argv[1:]),
                "cases": len(out),
                **count,
                "answers_stopped": sum(len(r["stopped"]) for r in out),
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()

"""Reads the invoices in eval/invoices and compares every value with what was written into them.

docker compose run --rm tests python -m eval.run [--ai] [name]
"""

import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal as D
from pathlib import Path

from mizan import config, finder, pointer, reader, values

HERE = Path(__file__).parent
NAMES = ("number", "date", "order", "tax_no", "iban", "net", "tax", "total")


def same(name, got, want) -> bool:
    return D(got) == D(want) if name in ("net", "tax", "total") else values.key(got) == values.key(want)


def measure(t: dict, ai: bool) -> dict:
    start = time.monotonic()
    words = finder.number_words(reader.read((HERE / "invoices" / t["file"]).read_bytes())["pages"])
    found, asked, problem = finder.find(words, config.OWN_TAX_NO, config.ORDER_PATTERN), False, None
    read_s = time.monotonic() - start
    if ai and finder.missing(found):
        asked = True
        try:
            found = pointer.fill(found, words, pointer.ask(pointer.text_with_marks(words))[0], {config.OWN_TAX_NO})
        except pointer.ModelDown as e:
            problem = str(e)
    f = {n: found["fields"][n].value for n in NAMES}
    wrong = {n: f[n] for n in NAMES if f[n] is not None and not same(n, f[n], t[n])}
    lines = [[x[n].value for n in ("quantity", "price", "amount")] for x in found["lines"]]
    right_lines = [[D(v or 0) for v in x] for x in lines] == [[D(v) for v in x] for x in t["lines"]]
    gaps = any(v is None for x in lines for v in x)
    if lines and not right_lines and not gaps:
        wrong["lines"] = lines
    missing = [n for n in NAMES if f[n] is None] + ([] if lines and not gaps else ["lines"])
    return {"file": t["file"], "set": t["set"], "layout": t["layout"], "scanned": t["scanned"], "missing": missing, "wrong": wrong, "by_ai": [n for n in NAMES if found["fields"][n].by == "ai" and f[n]] + (["lines"] if lines and found["lines"][0]["amount"].by == "ai" else []),
            "asked_ai": asked, "problem": problem, "read_seconds": round(read_s, 1), "seconds": round(time.monotonic() - start, 1)}  # fmt: skip


if __name__ == "__main__":
    truth = json.loads((HERE / "truth.json").read_text())
    ai, only = "--ai" in sys.argv, [a for a in sys.argv[1:] if a != "--ai"]
    truth = [t for t in truth if not only or only[0] in t["file"]]
    with ThreadPoolExecutor(1 if ai else min(4, os.cpu_count() or 1)) as pool:
        for r in pool.map(lambda t: measure(t, ai), truth):
            print(json.dumps(r, ensure_ascii=False), flush=True)

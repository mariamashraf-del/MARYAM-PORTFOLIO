"""Measures how well the connected reader understands patients.

python -m eval.run                                        the demo's word lists
AI_URL=... AI_MODEL=... AI_KEY=... python -m eval.run     a real model
"""

import json
import os
import re
import statistics
import time
from pathlib import Path

from makan import reader
from makan.words import is_emergency

here = Path(__file__).parent
url, model = os.environ.get("AI_URL", "http://localhost:8101/ai"), os.environ.get("AI_MODEL", "offline-rules")
rows = []
for text, expected in json.loads((here / "messages.json").read_text())["cases"]:
    start = time.monotonic()
    try:
        got = (
            {"intent": "medical", "by": "emergency words"}
            if is_emergency(text)
            else reader.read(text, True, url=url, model=model, timeout=300)
        )
    except reader.ReaderDown as e:
        got = {"intent": None, "error": str(e)}
    rows.append({"text": text, "expected": expected, **got, "seconds": round(time.monotonic() - start, 1)})

ACTS = {"accept", "leave_list", "cancel_appointment"}
wrong = [r for r in rows if r["intent"] != r["expected"]]
said = [r for r in rows if r.get("model_said", r["intent"]) in ACTS and r.get("model_said", r["intent"]) != r["expected"]]
medical = [r for r in rows if r["expected"] == "medical"]
result = {
    "model": model,
    "messages": len(rows),
    "right": len(rows) - len(wrong),
    # Books, cancels or removes someone who did not ask for it. This has to be 0.
    "harmful": len([r for r in wrong if r["intent"] in ACTS]),
    "harmful_without_our_checks": len(said),
    "medical_found": f"{len([r for r in medical if r['intent'] == 'medical'])} of {len(medical)}",
    "median_seconds": statistics.median(r["seconds"] for r in rows),
}
for r in wrong:
    print(r["expected"], "->", r["intent"], r["text"])
try:
    (here / "results" / f"{re.sub(r'[^\w.-]+', '-', model)}.json").write_text(
        json.dumps(result | {"mistakes": wrong, "answers": rows}, ensure_ascii=False, indent=2) + "\n"
    )
except OSError:
    print("The details were not saved, because this folder can't be written to.")
print(json.dumps(result, indent=2))

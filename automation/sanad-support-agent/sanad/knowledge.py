"""The shop's help pages: loading, and finding the right section by words and, if a model is set, by meaning."""

import hashlib
import json
import logging
import os
import re
import unicodedata
from pathlib import Path

import httpx

from .db import Conn

FOLDER = Path(__file__).parent.parent / "knowledge"
log = logging.getLogger("sanad.knowledge")
SAME = str.maketrans(dict(zip("أإآٱىةؤئ٠١٢٣٤٥٦٧٨٩", "اااايهوي0123456789", strict=True)))
SMALL = set(
    [
        "في",
        "من",
        "علي",
        "عن",
        "مع",
        "مش",
        "لو",
        "او",
        "انا",
        "عايز",
        "عايزه",
        "ممكن",
        "هل",
        "ايه",
        "هو",
        "هي",
        "ده",
        "دي",
        "اللي",
        "كل",
        "لما",
        "and",
        "the",
        "for",
        "with",
        "can",
        "you",
        "how",
        "what",
        "does",
        "are",
        "that",
        "this",
    ]
)


def fold(text: str) -> str:
    """Evens out spelling, so that إرجاع and ارجاع are the same word."""
    text = "".join(c for c in unicodedata.normalize("NFC", text) if not unicodedata.combining(c) and c != "ـ")
    return text.translate(SAME).lower()


def stems(text: str) -> list[str]:
    out = []
    for w in re.findall(r"[^\W_]+", fold(text)):
        if w in SMALL:
            continue
        w = re.sub(r"^(?:وال|بال|فال|كال|لل|ال|و|ب|ل)(?=.{3})", "", w)
        w = re.sub(r"(?:كم|ها|ات|ين|ون|ني|ه|ي|ك|ing|ed|s)$", "", w) if len(w) > 4 else w
        if len(w) > 1:
            out.append(w)
    return out


def _words(text: str) -> str:
    return " ".join(stems(text))


def load(c: Conn) -> int:
    """Brings the database in line with the files. Unchanged sections keep their vectors."""
    keep, changed = [], 0
    for f in sorted(FOLDER.glob("*/*.md")):
        title, *parts = re.split(r"^## ", f.read_text(), flags=re.M)
        page = title.strip().removeprefix("# ").strip()
        for n, part in enumerate(parts):
            head, body = part.split("\n", 1)
            row = (f.stem, f.parent.name, n)
            digest = hashlib.sha256((page + part).encode()).hexdigest()
            keep.append(list(row))
            changed += c.execute(
                "insert into sections (doc, language, n, title, body, hash, words) values (%s, %s, %s, %s, %s, %s, to_tsvector('simple', %s))"
                " on conflict (doc, language, n) do update set title = excluded.title, body = excluded.body, hash = excluded.hash, words = excluded.words, embedding = null"
                " where sections.hash <> excluded.hash",
                [*row, head.strip(), body.strip(), digest, _words(f"{page} {head} {head} {body}")],
            ).rowcount
    c.execute("delete from sections where not (doc || '/' || language || '/' || n) = any(%s)", [["/".join(map(str, k)) for k in keep]])
    return changed


def embed(texts: list[str], query: bool, timeout: float = 5) -> list[str]:
    model = os.environ["EMBED_MODEL"]
    prefix = {"embeddinggemma": ("title: none | text: ", "task: search result | query: ")}.get(model.split(":")[0], ("", ""))[query]
    url = os.environ.get("EMBED_URL") or os.environ["AI_URL"]
    key = os.environ.get("EMBED_KEY") or os.environ.get("AI_KEY") or "none"
    r = httpx.post(
        f"{url}/embeddings",
        json={"model": model, "input": [prefix + t for t in texts]},
        headers={"Authorization": f"Bearer {key}"},
        timeout=timeout,
    )
    r.raise_for_status()
    vectors = [d["embedding"] for d in r.json()["data"]]
    if len(vectors) != len(texts) or any(len(v) != 768 for v in vectors):
        raise ValueError("vectors of another size than expected")
    return [json.dumps(v) for v in vectors]


def embed_missing(c: Conn) -> int:
    """A few at a time and one worker at a time, so that customers don't wait for it."""
    if not os.environ.get("EMBED_MODEL") or not c.execute("select pg_try_advisory_xact_lock(4412) ok").fetchone()["ok"]:
        return 0
    rows = c.execute("select id, title, body from sections where embedding is null order by id limit 4 for update skip locked").fetchall()
    for r, v in zip(rows, embed([f"{r['title']}. {r['body']}" for r in rows], False, 120) if rows else [], strict=True):
        c.execute("update sections set embedding = %s where id = %s", [v, r["id"]])
    return len(rows)


def search(c: Conn, query: str, language: str, own_words: str = "", limit: int = 3) -> list[dict]:
    """By words and by meaning, for the model's query and for what the customer wrote. A section high in several lists wins.

    The customer's words help when the model rewrites a question with words that no help page uses.
    """
    texts, lists = list(dict.fromkeys(t for t in (query, own_words[:300]) if t)), []
    for text in texts:
        if words := list(dict.fromkeys(stems(text)))[:20]:
            rows = c.execute(
                "select id from sections, to_tsquery('simple', %s) q where words @@ q order by ts_rank(words, q, 1) desc, language = %s desc limit 12",
                [" | ".join(f"'{w}'" for w in words), language],
            ).fetchall()
            lists.append([r["id"] for r in rows])
    if os.environ.get("EMBED_MODEL"):
        try:
            for vector in embed(texts, True, 15):
                rows = c.execute(
                    "select id from sections where embedding is not null and language = %s and embedding <=> %s::vector < 0.75 order by embedding <=> %s::vector limit 6",
                    [language, vector, vector],
                )
                lists.append([r["id"] for r in rows])
        except (httpx.HTTPError, ValueError, KeyError) as e:
            log.warning("search by meaning failed: %s", type(e).__name__)
    score: dict[int, float] = {}
    for ids in lists:
        for place, i in enumerate(ids):
            score[i] = score.get(i, 0) + 1 / (10 + place)
    rows = {r["id"]: r for r in c.execute("select id, doc, n, language, title, body from sections where id = any(%s)", [list(score)])}
    best = sorted(score, key=lambda i: -score[i] - (0.02 if rows[i]["language"] == language else 0))
    seen, out = set(), []
    for i in best:  # The same section in the other language adds nothing.
        if (key := (rows[i]["doc"], rows[i]["n"])) not in seen:
            seen.add(key)
            out.append(rows[i])
    return out[:limit]

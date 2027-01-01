"""Turns a file into words with their place on the page, and a picture of each page.

Places are measured in page widths, so that a distance means the same in both directions.

Files come from strangers, so this runs in a process of its own with limits on time and memory:
    python -m mizan.reader < file > result.json
"""

import base64
import io
import json
import os
import re
import subprocess
import sys
import unicodedata

MAX_PAGES, SECONDS, MEMORY = 12, 90, 1_500_000_000
DOUBT = 80  # a figure read from a picture with less certainty than this, in percent, needs a proof
DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")
ARABIC = re.compile(r"[\u0621-\u064a]")
# In a word with Arabic letters, these parts still run from left to right.
LEFT_TO_RIGHT = re.compile(r"[0-9A-Za-z\u0660-\u0669](?:[0-9A-Za-z\u0660-\u0669.,٫٬/]*[0-9A-Za-z\u0660-\u0669])?")


class Unreadable(Exception):
    """The reason is one of: type, damaged, password, pages, slow."""


def logical(seen: str) -> str:
    """Letters as they stand on the page, from left to right, put into reading order."""
    if not ARABIC.search(unicodedata.normalize("NFKC", seen)):
        return unicodedata.normalize("NFKC", seen)
    # Reversed before taking ligatures apart: one sign for two letters has them in the right order already.
    turned = unicodedata.normalize("NFKC", seen[::-1])
    return LEFT_TO_RIGHT.sub(lambda m: m[0][::-1], turned)


def read(file: bytes) -> dict:
    """In its own process. Raises Unreadable."""
    try:
        done = subprocess.run([sys.executable, "-m", "mizan.reader"], input=file, capture_output=True, timeout=SECONDS, env=_little_env())
    except subprocess.TimeoutExpired as e:
        raise Unreadable("slow") from e
    try:
        out = json.loads(done.stdout)
    except ValueError as e:
        raise Unreadable("damaged") from e
    if "problem" in out:
        raise Unreadable(out["problem"])
    return out


def _little_env() -> dict:
    """No passwords or keys for a process that opens strangers' files."""
    return {k: v for k, v in os.environ.items() if k in ("PATH", "HOME", "LANG", "TESSDATA_PREFIX", "PYTHONPATH")} | {
        "OMP_THREAD_LIMIT": "1"
    }


def _from_text(page) -> list[dict]:
    words = page.extract_words(x_tolerance_ratio=0.18, y_tolerance=2, keep_blank_chars=False, use_text_flow=False, return_chars=False)
    w = float(page.width)
    return [{"t": logical(x["text"]), "box": [x["x0"] / w, x["top"] / w, x["x1"] / w, x["bottom"] / w]} for x in words]


def _from_picture(image) -> list[dict]:
    import tesserocr as t

    words = []
    with t.PyTessBaseAPI(path=os.environ["TESSDATA_PREFIX"], lang="eng+ara", psm=t.PSM.AUTO) as ocr:
        ocr.SetImage(image)
        ocr.SetSourceResolution(250)
        ocr.Recognize()
        for w in t.iterate_level(ocr.GetIterator(), t.RIL.WORD):
            if w.Empty(t.RIL.WORD):
                continue
            text, box, sure = w.GetUTF8Text(t.RIL.WORD).strip(), w.BoundingBox(t.RIL.WORD), w.Confidence(t.RIL.WORD)
            if text and box and re.search(r"\w", text) and sure > 25:
                x0, y0, x1, y1 = box
                place = [v / image.width for v in (x0, y0, x1, y1)]
                words.append({"t": logical(text), "box": place, "sure": round(sure)})
    _look_again(image, words)
    return words


def _look_again(image, words: list[dict]) -> None:
    """A lone digit, such as a quantity of 1, is often taken for a letter, and a point gets lost in 1.55.
    Doubtful words are read again as figures, in a few sizes. The readings are only hints: one is used later
    only if the sums prove it."""
    import tesserocr as t

    short = [w for w in words if len(w["t"]) <= 3 and w["sure"] < 85 and not w["t"].isdigit()]
    figures = [w for w in words if w["sure"] < DOUBT and 3 <= len(w["t"]) <= 14 and re.search(r"\d", w["t"])]
    with t.PyTessBaseAPI(path=os.environ["TESSDATA_PREFIX"], lang="eng", psm=t.PSM.SINGLE_LINE) as ocr:
        for some, signs in ((short[:40], "0123456789"), (figures[:40], "0123456789.,")):
            ocr.SetVariable("tessedit_char_whitelist", signs)
            for w in some:
                x0, y0, x1, y1 = (v * image.width for v in w["box"])
                readings = []
                for pad, zoom in ((0.3, 1), (0.6, 2), (1.0, 2), (0.3, 3), (1.0, 1)):
                    p = pad * (y1 - y0)
                    cut = image.crop((int(x0 - p), int(y0 - p), int(x1 + p), int(y1 + p)))
                    ocr.SetImage(cut.resize((cut.width * zoom, cut.height * zoom)))
                    ocr.SetSourceResolution(250 * zoom)
                    said = ocr.GetUTF8Text().strip()
                    if re.fullmatch(r"\d[\d.,]*", said) and said not in readings:
                        readings.append(said)
                if readings:
                    w["digits"] = readings


def _read_here(file: bytes) -> dict:
    import pdfplumber
    import pypdfium2
    from PIL import Image, ImageOps

    Image.MAX_IMAGE_PIXELS = 60_000_000
    pages = []
    if file[:5] == b"%PDF-" or b"%PDF-" in file[:1024]:
        try:
            pdf = pypdfium2.PdfDocument(file)
        except pypdfium2.PdfiumError as e:
            raise Unreadable("password" if "password" in str(e).lower() else "damaged") from e
        if len(pdf) > MAX_PAGES:
            raise Unreadable("pages")
        with pdfplumber.open(io.BytesIO(file)) as plumb:
            for picture, text in zip(pdf, plumb.pages, strict=True):
                # A poster-sized page must not eat all memory.
                scale = min(250 / 72, 3600 / max(picture.get_size()))
                image = picture.render(scale=scale).to_pil().convert("L")
                words = _from_text(text)
                scanned = (
                    sum(len(w["t"]) for w in words) < 25 or sum("\ufffd" in w["t"] or "(cid:" in w["t"] for w in words) > len(words) / 4
                )
                pages.append((image, _from_picture(image) if scanned else words, scanned))
    elif file[:3] == b"\xff\xd8\xff" or file[:8] == b"\x89PNG\r\n\x1a\n":
        image = ImageOps.exif_transpose(Image.open(io.BytesIO(file), formats=("JPEG", "PNG"))).convert("L")
        image.thumbnail((3000, 3000))
        pages.append((image, _from_picture(image), True))
    else:
        raise Unreadable("type")
    out = []
    for image, words, scanned in pages:
        image.thumbnail((1300, 1900))
        png = io.BytesIO()
        image.quantize(16).save(png, "PNG", optimize=True)
        out.append({"image": base64.b64encode(png.getvalue()).decode(), "size": image.size, "scanned": scanned, "words": words[:3000]})
    return {"pages": out}


if __name__ == "__main__":
    import resource

    resource.setrlimit(resource.RLIMIT_AS, (MEMORY, MEMORY))
    resource.setrlimit(resource.RLIMIT_CPU, (SECONDS, SECONDS))
    try:
        result = _read_here(sys.stdin.buffer.read())
    except Unreadable as e:
        result = {"problem": str(e)}
    except Exception as e:
        print(type(e).__name__, file=sys.stderr)
        result = {"problem": "damaged"}
    print(json.dumps(result, ensure_ascii=False))

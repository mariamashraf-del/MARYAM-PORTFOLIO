"""A calendar feed for each doctor. Google Calendar, Outlook and Apple Calendar can subscribe to it, free and without an API key."""

from datetime import UTC, datetime


def _text(s: str) -> str:
    return s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def _fold(line: str) -> str:
    """Lines may have at most 75 bytes."""
    out, size = "", 0
    for ch in line:
        n = len(ch.encode())
        if size + n > 73:
            out, size = out + "\r\n ", 1
        out, size = out + ch, size + n
    return out


def feed(name: str, rows: list[dict], now: datetime) -> str:
    """Patients appear with initials only, because calendars are shared and synced to phones."""
    stamp = now.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Makan//EN", f"X-WR-CALNAME:{_text(name)}"]
    for r in rows:
        initials = " ".join(f"{w[0]}." for w in r["patient"].split()[:2])
        times = [t.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ") for t in (r["during"].lower, r["during"].upper)]
        lines += [
            "BEGIN:VEVENT",
            f"UID:{r['id']}@makan",
            f"DTSTAMP:{stamp}",
            f"DTSTART:{times[0]}",
            f"DTEND:{times[1]}",
            f"SUMMARY:{_text(initials)}",
            "END:VEVENT",
        ]
    return "\r\n".join(_fold(x) for x in [*lines, "END:VCALENDAR"]) + "\r\n"

"""Writes .env with random secrets. Never overwrites one."""

import re
import secrets
from pathlib import Path

root = Path(__file__).parent.parent
env = root / ".env"
if env.exists():
    raise SystemExit(".env exists already. Nothing was changed.")
text = re.sub(
    r"^([A-Z_]+)=$",
    lambda m: f"{m[1]}={secrets.token_hex(6 if m[1] == 'DESK_PASSWORD' else 24)}",
    (root / ".env.example").read_text(),
    flags=re.M,
)
env.touch(mode=0o600)
env.write_text(text)
print("Wrote .env with new secrets.")
print("The desk password (for omar and salma) is:", re.search(r"^DESK_PASSWORD=(.*)$", text, re.M)[1])

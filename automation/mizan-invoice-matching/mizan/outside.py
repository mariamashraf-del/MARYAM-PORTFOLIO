"""The services around Mizan: the ordering system, Google Sheets and the mailbox."""

import os
import smtplib
import ssl
from email.message import EmailMessage

import httpx


class Down(Exception):
    pass


def _get(path: str) -> dict | list | None:
    try:
        r = httpx.get(f"{os.environ['ERP_URL']}{path}", headers={"Authorization": f"Bearer {os.environ['ERP_TOKEN']}"}, timeout=10)
        if r.status_code == 404:
            return None
        r.raise_for_status()
        return r.json()
    except (httpx.HTTPError, ValueError) as e:
        raise Down(f"ordering system: {type(e).__name__}") from e


def order(order_id: str) -> dict | None:
    """{"id", "supplier", "ordered", "lines": [{"sku", "name_en", "name_ar", "quantity", "price", "received"}]}"""
    return _get(f"/orders/{order_id}")


def suppliers() -> list[dict]:
    """[{"id", "name_en", "name_ar", "tax_no", "email", "iban"}]"""
    return _get("/suppliers") or []


_google = None


def _sheet_token() -> str:
    """In the demo a fixed token. For real use, a Google service account that the sheet is shared with."""
    global _google
    if not (file := os.environ.get("GOOGLE_SERVICE_ACCOUNT_FILE")):
        return os.environ["SHEETS_TOKEN"]
    from google.auth.transport.requests import Request
    from google.oauth2.service_account import Credentials

    if _google is None:
        _google = Credentials.from_service_account_file(file, scopes=["https://www.googleapis.com/auth/spreadsheets"])
    if not _google.valid:
        _google.refresh(Request())
    return _google.token


def write_rows(tab: str, rows: list[tuple[int, list]]) -> None:
    """Every row has its fixed place, so a repeated call changes nothing. RAW keeps text from turning into a formula."""
    url = f"{os.environ['SHEETS_URL']}/v4/spreadsheets/{os.environ['SHEET_ID']}/values:batchUpdate"
    data = [{"range": f"{tab}!A{n}", "majorDimension": "ROWS", "values": [cells]} for n, cells in rows]
    try:
        r = httpx.post(
            url, json={"valueInputOption": "RAW", "data": data}, headers={"Authorization": f"Bearer {_sheet_token()}"}, timeout=20
        )
        r.raise_for_status()
    except Exception as e:
        raise Down(f"sheet: {type(e).__name__}") from e


def send_mail(message_id: str, to: str, subject: str, body: str) -> None:
    m = EmailMessage()
    m["From"], m["To"], m["Subject"], m["Message-ID"] = os.environ["MAIL_ADDRESS"], to, " ".join(subject.split()), message_id
    m.set_content(body)
    host, port, tls = os.environ["SMTP_HOST"], int(os.environ["SMTP_PORT"]), os.environ.get("MAIL_TLS", "true") == "true"
    try:
        with (
            smtplib.SMTP_SSL(host, port, timeout=20, context=ssl.create_default_context())
            if tls
            else smtplib.SMTP(host, port, timeout=20) as s
        ):
            if tls:
                s.login(os.environ["MAIL_USER"], os.environ["MAIL_PASSWORD"])
            s.send_message(m)
    except (OSError, smtplib.SMTPException) as e:
        raise Down(f"mail: {type(e).__name__}") from e

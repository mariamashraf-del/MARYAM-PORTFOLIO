# Connecting real services

All settings are in `.env`. After a change, run `docker compose up -d` again. None of these connections has been tested with a live account.

## Mailbox

Use a mailbox only for invoices. Mizan reads the inbox and never deletes or marks anything.

```
MAIL_TLS=true
IMAP_HOST=imap.your-provider.com
IMAP_PORT=993
SMTP_HOST=smtp.your-provider.com
SMTP_PORT=465
MAIL_ADDRESS=invoices@your-company.com
MAIL_USER=invoices@your-company.com
MAIL_PASSWORD=
REPORT_TO=finance@your-company.com
```

Gmail needs an app password. Microsoft 365 no longer accepts passwords for IMAP, so it needs OAuth, which isn't part of this project.

On its first start, Mizan reads everything in the inbox. Begin with an empty one.

## Google Sheets

1. In Google Cloud, switch on the Google Sheets API and create a service account with a key file.
2. Make a sheet with two tabs named `Approved` and `Weekly`, and share it with the service account's address as an editor.
3. Put the key file outside the project folder, and give the `worker` service in `docker-compose.yml` read access: `volumes: ["/path/key.json:/run/google.json:ro"]`. The application runs as an ordinary user, who must be able to read the file.
4. Set:

```
SHEETS_URL=https://sheets.googleapis.com
SHEET_ID=the long part of the sheet's address
GOOGLE_SERVICE_ACCOUNT_FILE=/run/google.json
```

Don't sort or insert rows in these tabs, because every invoice has its fixed row. Use another tab with a filter instead.

## Ordering system

Mizan only reads. It needs two calls, with the token in `ERP_TOKEN`:

| Call | Answer |
| --- | --- |
| `GET /orders/{number}` | `id`, `supplier`, and `lines` with `sku`, `name_en`, `name_ar`, `quantity`, `price`, `received`, or 404 |
| `GET /suppliers` | List of `id`, `name_en`, `name_ar`, `tax_no`, `email`, `iban` |

If yours differs, change `mizan/outside.py`, the only file that knows these calls. `sim/app.py` shows the exact fields.

## Your rules

| Setting | Meaning |
| --- | --- |
| `OWN_TAX_NO` | Your tax number, so it isn't taken for the supplier's |
| `ORDER_PATTERN` | What your order numbers look like, as a regular expression |
| `AUTO_LIMIT`, `CLERK_LIMIT` | Above them, a person or the manager has to approve |
| `PRICE_TOLERANCE` | 0.005 is half a percent |
| `TAX_RATE` | 0.14 is 14% |

Labels on invoices are at the top of `mizan/finder.py`. If a supplier uses another word for "Total", add it there. The company name in letters is in `mizan/texts.py`.

## Model

Any service with OpenAI-style `/chat/completions` works: set `AI_URL`, `AI_MODEL` and `AI_KEY`. `AI_EFFORT=none` turns off the long thinking of some models. Leave it empty for services that don't know this setting. The text of the invoice is sent there, so a model on your own computer is the private choice. With `AI_URL=` left empty, Mizan works without one.

## Team

```bash
docker compose run --rm app python -m mizan.staff add mona "Mona Adel" clerk
```

`clerk` approves up to the limit, `manager` any amount.

## Before going live

- Set `DEMO=0` and `RETRY_FACTOR=1`, and remove `MAIL_EVERY_SECONDS`. The demo's two people exist only in a database that was started with `DEMO=1`, so begin with an empty one.
- Remove the `sim` and `mail` services.
- Put Mizan behind HTTPS and set `HTTPS=true`.
- Start with `AUTO_LIMIT=0`, so that a person approves everything. Raise it once you have seen enough good readings from your own suppliers.
- Collect 50 real invoices and measure with them. `eval/truth.json` shows the format.
- Back up the database, and try restoring it. It holds the original files, which usually have to be kept for years.

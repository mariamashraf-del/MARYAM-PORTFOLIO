# Connecting real services

All settings are in `.env`. After a change, run `docker compose up -d` again. None of these connections has been tested with a live account.

## Model

Any service with OpenAI-style `/chat/completions` and tools works: set `AI_URL`, `AI_MODEL` and `AI_KEY`. For vectors, set `EMBED_MODEL`, and `EMBED_URL` and `EMBED_KEY` if they come from somewhere else. The model has to return 768 numbers. `AI_EFFORT=none` turns off the long thinking of some models. Leave it empty for services that don't know this setting.

Measure a model before customers meet it:

```bash
docker compose run --rm --build tests python -m eval.run
```

This empties the demo's chats. Never run it against real data. Read every case marked `wrong` or `read`. With `AI_PRICE_IN` and `AI_PRICE_OUT`, the desk's data (`/api/desk`) includes the cost of the day.

## Order system

Sanad expects five calls. If your shop's differ, change `sanad/shop.py`, the only file that knows them.

| Call | Answer |
| --- | --- |
| `GET /customers/by-phone/{phone}` | `id`, `name`, or 404 |
| `GET /customers/{id}/orders` | Orders with items, prices, status, refunds |
| `POST /orders/{id}/cancel` | `reference` |
| `POST /orders/{id}/address` | `reference` |
| `POST /orders/{id}/refunds` | `reference` |

Changes come with an `Idempotency-Key`. **The order system has to respect it**: the same key again must return the first result and do nothing. If yours can't, put a small service in between that remembers keys. Without that, a lost answer can refund twice.

`sim/app.py` shows the exact fields.

## Help desk and text messages

- `HELPDESK_URL`: Sanad sends `external_id`, `subject` and `body` to `/tickets` and expects an `id`. The same `external_id` has to update the ticket instead of opening a second one.
- `SMS_URL`: Sanad sends `to` and `text`.

Both use a bearer token. Zendesk, Freshdesk and SMS providers each need a few lines in `sanad/worker.py` and `sanad/api.py`.

## Your rules and help pages

- Rules are at the top of `sanad/policy.py`.
- Help pages are in `knowledge/ar` and `knowledge/en`. Each `##` is one section. Both languages need the same sections in the same order. Changes are read when the app starts.
- A test checks that the main numbers are the same in both places.

## Team

```bash
docker compose run --rm app python -m sanad.staff add mona "Mona Adel" agent
```

`agent` may approve up to 3,000 EGP, `lead` any amount.

## Before going live

- Set `DEMO=0` and `RETRY_FACTOR=1`. The demo's two colleagues exist only in a database that was started with `DEMO=1`, so begin with an empty one.
- Remove the `sim` service.
- Put Sanad behind HTTPS and set `HTTPS=true`. Limits count by address, so let uvicorn trust your proxy with `--proxy-headers` and `--forwarded-allow-ips`.
- Start with a colleague's approval for everything: set `AUTO_REFUND_LIMIT` to 0 and adjust the help page. Raise it once you have seen enough good decisions.
- Chats are deleted 180 days after they close (`KEEP_CHATS_DAYS`). The steps are kept, and contain what the model wrote. Decide how long you may keep them.
- Back up the database, and try restoring it.
- Check the rules for personal data in your country, above all if the model runs elsewhere.

# Connecting real services

All settings are in `.env`. After a change, run `docker compose up -d` again. None of these connections has been tested with a live account.

## AI model

Any service with an OpenAI-style `/chat/completions` address and JSON answers.

| Option | `AI_URL` | Notes |
| --- | --- | --- |
| [Ollama](https://ollama.com) on your computer | `http://host.docker.internal:11434/v1` | Free, and customer texts stay with you. On Linux, add `extra_hosts: ["host.docker.internal:host-gateway"]` to the `n8n` service |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | Has a free tier with limits. Read how free-tier data may be used before sending customer texts |
| OpenAI and others | The address in their documentation | Usually paid |

Measure a model before you trust it:

```bash
AI_URL=http://localhost:11434/v1 AI_MODEL=your-model npm run eval
```

Look at `wrongly_confirmed_or_cancelled` first. It should be 0. The two small models we tried were not good enough; see the results in the [README](../README.md#results).

## WhatsApp Cloud API

1. Create an app with WhatsApp at [developers.facebook.com](https://developers.facebook.com) and add a phone number.
2. Fill in:
   - `WHATSAPP_URL=https://graph.facebook.com/` followed by the current API version
   - `WHATSAPP_PHONE_ID`, the phone number ID
   - `WHATSAPP_TOKEN`, a permanent system-user token
   - `WHATSAPP_APP_SECRET`, the app secret
3. Put the hub behind HTTPS and add `HTTPS: "true"` to its environment in `docker-compose.yml`.
4. In the app's webhook settings enter `https://your-address/hooks/whatsapp` and the value of `WHATSAPP_VERIFY_TOKEN`. Subscribe to `messages`.
5. Register the templates below in Arabic and English, in the category "utility".

| Template | Values, in order | Quick-reply buttons |
| --- | --- | --- |
| `takeed_ask_confirm` | name, order, shop, total, address | confirm, change address, cancel |
| `takeed_remind` | name, order, total | confirm, change address, cancel |
| `takeed_auto_confirmed` | name, order, total, address | change address, cancel |
| `takeed_confirmed` | order, total | none |
| `takeed_cancelled` | order | none |

The texts are in `logic/messages.js`. Replace `{name}` with `{{1}}` and so on.

## Shop

Send each new order to `POST /hooks/shop`:

```json
{
  "order_id": "BW-1042", "payment_method": "cod", "currency": "EGP", "total": 850,
  "customer": { "name": "سارة محمود", "phone": "01012345678" },
  "items": [{ "sku": "V-1", "name": "فازة سيراميك", "quantity": 1, "price": 800 }],
  "address": { "line": "شارع سوريا عمارة 14", "area": "المهندسين", "city": "الجيزة" }
}
```

Two headers sign it. `X-Timestamp` is the time in seconds. `X-Shop-Signature` is `sha256=` and the HMAC-SHA256 of `timestamp.body` with `SHOP_SECRET`. Shopify and WooCommerce use their own formats, so they need a small adapter next to `readOrder` in `services/hub/events.ts`.

## Courier

Each courier has its own API. Change two things:

- the request in the workflow "Ship an order" and `decideShipment` in `logic/rules.js`
- `POST /hooks/courier`, which receives `delivered` and `refused`

## Before going live

- Remove the `sandbox` service and `db/04-demo-data.sql`.
- Remove the `ports` of `n8n`, or keep them on 127.0.0.1.
- Back up the database, and the value of `N8N_ENCRYPTION_KEY`.
- Put a rate limit in front of the hub.
- Have the privacy notice and the consent to WhatsApp messages checked for your country.

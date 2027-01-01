# Connecting real services

All settings are in `.env`. After a change, run `docker compose up -d` again. None of these connections has been tested with a live account.

## HubSpot

1. Create an app in HubSpot with access to contacts, deals and notes: reading and writing for contacts and deals, and writing for contact and deal properties during setup.
2. Set `HUBSPOT_URL=https://api.hubapi.com`, `HUBSPOT_TOKEN` and `HUBSPOT_CLIENT_SECRET`.
3. Add the two properties Wusla needs:

```bash
docker compose run --rm --build tests node scripts/hubspot-properties.ts
```

4. Put Wusla behind HTTPS and set `PUBLIC_URL` to its address, for example `https://homes.example.com`. HubSpot signs the exact address, so it has to match.
5. Add a webhook to `https://homes.example.com/hooks/hubspot` for changes of the deal properties `dealstage` and `hubspot_owner_id`.
6. If your pipeline has its own stages, set `HUBSPOT_PIPELINE`, `HUBSPOT_STAGE_NEW`, `HUBSPOT_STAGE_ACCEPTED` and `HUBSPOT_STAGE_LOST` to their internal names. Any stage other than the new and the lost one counts as accepted.
7. Put each agent's HubSpot owner number into `agents.crm_owner_id`.

Wusla ignores changes marked `INTEGRATION`, because its own come back that way. Check in HubSpot's webhook log that this is the value you see for them.

## WhatsApp Cloud API

1. Create an app with WhatsApp at [developers.facebook.com](https://developers.facebook.com) and add a phone number.
2. Set `WHATSAPP_URL` (`https://graph.facebook.com/` and the current API version), `WHATSAPP_PHONE_ID`, `WHATSAPP_TOKEN` and `WHATSAPP_APP_SECRET`.
3. In the webhook settings enter `https://homes.example.com/hooks/whatsapp` and the value of `WHATSAPP_VERIFY_TOKEN`. Subscribe to `messages`.

Wusla only answers messages, so it stays inside WhatsApp's 24-hour window and needs no templates.

## Property portals

`POST /hooks/portal` with JSON:

```json
{ "source": "portal-name", "id": "their-number", "name": "…", "phone": "+20…", "message": "…", "ref": "W1018" }
```

`X-Timestamp` is the time in seconds, and `X-Signature` is `sha256=` and the HMAC-SHA256 of `timestamp.body` with `PORTAL_SECRET`. Portals that can only send emails need a small translator in front.

## AI

Any service with OpenAI-style `/chat/completions` works: set `AI_URL`, `AI_MODEL` and `AI_KEY`. Measure it before you use it:

```bash
docker compose run --rm -e AI_URL=https://your-service.example/v1 -e AI_MODEL=your-model -e AI_KEY=your-key tests node eval/run.ts
```

Look at `unwanted_taken` and `must_invented` first. Both should be 0.

For search by meaning, set `EMBED_MODEL`, and `EMBED_URL` and `EMBED_KEY` if it is another service. The model has to return 768 numbers. Another model needs its own limit, which `eval/meaning.ts` helps to find. After changing the model, clear the old vectors with `update sentences set embedding = null`.

## Before going live

- Set `DEMO=0`, `MINUTE_SECONDS=60` and `ALWAYS_OPEN=0`.
- Remove the `sim` service. Fill an empty database with your homes, sentences and agents.
- Behind a proxy that sets `X-Forwarded-For`, set `TRUST_PROXY=1`. Without it, all visitors share one limit.
- Watch `/healthz`: `late` and `given_up` should stay at 0.
- Back up the database, and try restoring it.
- Check the rules for personal data in your country.

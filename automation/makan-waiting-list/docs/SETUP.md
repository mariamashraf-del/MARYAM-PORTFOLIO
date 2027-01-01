# Connecting real services

All settings are in `.env`. After a change, run `docker compose up -d` again. None of these connections has been tested with a live account.

## WhatsApp Cloud API

1. Create an app with WhatsApp at [developers.facebook.com](https://developers.facebook.com) and add a phone number.
2. Fill in `WHATSAPP_URL` (`https://graph.facebook.com/` and the current API version), `WHATSAPP_PHONE_ID`, `WHATSAPP_TOKEN` and `WHATSAPP_APP_SECRET`.
3. Put the API behind HTTPS and set `HTTPS=true`.
4. In the app's webhook settings enter `https://your-address/hooks/whatsapp` and the value of `WHATSAPP_VERIFY_TOKEN`. Subscribe to `messages`.
5. Register every text in `makan/texts.py` as a template, in Arabic and English, in the category "utility". The name is `makan_` and the key, for example `makan_offer`. Replace the names in braces with `{{1}}`, `{{2}}` and so on, in the order they appear. Texts listed in `WITH_BUTTONS` need two quick-reply buttons.

WhatsApp charges for some messages. Check [the current prices](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) first.

## AI model

Any service with an OpenAI-style `/chat/completions` address. Set `AI_URL`, `AI_MODEL` and `AI_KEY`, and measure it before you trust it:

```bash
docker compose run --rm -e AI_URL=https://your-service.example/v1 -e AI_MODEL=your-model -e AI_KEY=your-key tests python -m eval.run
```

Look at `harmful` first. It has to be 0. Patients may write about their health, so a model on the clinic's own computer is the safer choice.

## The clinic's own system

Makan keeps its own copy of the appointments. Two connections exist:

- **Cancellations in.** `POST /hooks/clinic` with `{"event": "cancelled", "appointment_id": 12}`. `X-Timestamp` is the time in seconds, and `X-Clinic-Signature` is `sha256=` and the HMAC-SHA256 of `timestamp.body` with `CLINIC_SECRET`.
- **Calendars out.** Subscribe to `https://your-address/calendar/1.ics?key=` with the value of `CALENDAR_KEY`. Calendar apps refresh such feeds on their own schedule, sometimes only every few hours.

Loading appointments from a clinic's system depends on that system and is not part of this project.

## Before going live

- Set `DEMO=0`, `MINUTE_SECONDS=60`, `QUIET_FROM=21:00` and `QUIET_TO=09:00`.
- Remove the `sim` service. Enter doctors, services and appointments in an empty database.
- Back up the database, and try restoring it.
- Put a rate limit in front of the API.
- Record each patient's agreement to WhatsApp messages.
- Check the rules for health data in your country.

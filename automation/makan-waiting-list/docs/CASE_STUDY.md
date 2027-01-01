# Makan: no more empty chairs

**A WhatsApp assistant that offers a cancelled appointment to the waiting list, fairly and within minutes.**

*Concept project for an invented clinic in Cairo.*

## The problem

Every clinic knows both sides of it. One patient cancels this morning, and the chair stays empty. Twenty others have waited for weeks. The reception could call them, but it has a room full of people.

## The solution

When an appointment is cancelled, Makan writes to the few people it suits:

> **Clinic:** أهلًا منال، فضي معاد عند د. ليلى منصور بكرة الساعة 12:30 م. لو يناسبك احجزه قبل 10:20 ص.
> **Patient:** احجزلي
> **Clinic:** تم يا منال. معادك عند د. ليلى منصور بكرة الساعة 12:30 م.

The first yes gets it. Everyone else is told at once and keeps their place. If nobody can come, the reception sees who is worth a call.

## What makes it dependable

- **It is fair.** Urgent patients come first, then whoever has waited longest. The reception sees the reason beside every name.
- **No double bookings.** When several people say yes in the same second, exactly one gets the slot. This was tested with many at once.
- **It is careful with health.** It gives no medical advice, never names the treatment in a message, and answers certain emergency words with the ambulance number.
- **The AI only reads.** It can't book, cancel or choose anyone.
- **No offers are sent at night.**

## What was tested

115 automatic tests, including 16 complete conversations and a stress test with hundreds of random actions at once. The results are in the [README](../README.md#results).

## What it could be worth

No clinic has used Makan, so there are no savings to report. A clinic can estimate its own:

> cancelled appointments a month × share that stays empty today × share Makan could fill × price of a visit

For example, 120 cancellations, 60% empty, half of them filled and 400 EGP a visit gives 120 × 0.60 × 0.50 × 400 = **14,400 EGP a month**. Every number in this example is made up. Replace them with your own, and subtract the cost of the messages and the AI.

## What I did

Process design, rules, database, API, background workers, AI checks, the reception page in two languages and the tests.

*Python, FastAPI, PostgreSQL, WhatsApp Cloud API format, any OpenAI-style AI model, Docker*

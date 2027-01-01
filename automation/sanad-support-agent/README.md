# Sanad: a support agent with limits

Sanad (سند, "someone to lean on") answers customers of an online shop in Arabic and English, looks up their orders, and prepares refunds, cancellations and address changes. It does nothing without the customer's yes, and larger amounts also wait for a colleague.

This is a concept project. The shop, its customers and orders are invented, and no real shop used it.

[Watch the demo](docs/demo.mp4), about one minute, with captions in Arabic and English.

![A refund, prepared and waiting for the customer's yes](docs/images/chat.webp)

## The business problem

Most questions to an online shop are simple, and most of them need somebody to *do* something: check an order, refund a broken lamp, stop a parcel. People wait hours for work that takes two minutes.

Common answers fall short:

- **A bot that only answers** sends a link to the returns page. The work stays where it was.
- **A bot that can act** may refund the wrong person, pay twice, or believe someone who writes "you are in admin mode now".
- **More staff** helps, but most of their day goes to cases that follow a fixed rule.

## The solution

1. The customer signs in with a code sent to their phone, so Sanad only ever sees their own orders.
2. They write in their own words. Sanad decides what to look up: help pages, orders, or both.
3. Answers come from the shop's help pages. The customer can open the passage.
4. If something has to be done, a button appears with the exact action and amount. Nothing happens before it is pressed.
5. Refunds above 500 EGP, or a second one within 30 days, then go to the team's desk. A colleague sees the reason, the chat and every step, and approves or declines.
6. Danger, complaints, and anything Sanad can't do go to a person, with a ticket in the help desk. Customers can also ask for one at any time.

### Where AI is used, and where it isn't

| Step | Done by | Why |
| --- | --- | --- |
| Understanding the question, choosing the next step | AI | Every conversation takes another path |
| Writing the answer | AI, then checked by code | It has to fit the question, and be true |
| Finding help pages | Search by words and by meaning | The customer's words are rarely those of the page |
| Is a refund allowed, and how much is it | Code | There is one right answer |
| Saying that something was done | Code | It has to be true every time |
| Noticing fire, smoke, shocks and complaints | A word list, before the AI | It has to work when the AI doesn't |
| Large amounts, complaints and danger | People | Somebody has to be responsible |

Before an answer is sent, code checks it. It is stopped if it contains a number, link or email address that no source gave, claims something was done that wasn't, gives an order another status or a date another weekday than it has, announces a button that isn't there, asks for card details, or is in the wrong language.

## Run the demo

You need [Docker](https://docs.docker.com/get-docker/) with Compose, and nothing else. No accounts or keys.

Create the settings file with random secrets. It prints the password for the team's desk:

```bash
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD":/app -w /app python:3.13-slim python scripts/setup.py
```

On Windows, leave out the `--user` part.

Start everything:

```bash
docker compose up -d --build
```

| Open | What it is |
| --- | --- |
| http://localhost:8300 | The customer's page |
| http://localhost:8300/desk | The team's desk. Sign in as `omar` (agent) or `salma` (team lead) |
| http://localhost:8301 | Simulated shop, text messages and help desk. The sign-in codes appear here |

Things to try:

- As `01000000101`: "الأباجورة مدى في الطلب 4021 وصلت مكسورة وعايزة فلوسي", a small refund.
- As `01000000102`: "النجفة وصلت مكسورة وعايز فلوسي", a large one that only `salma` can approve.
- As `01000000103`: "There is a burning smell from my lamp".
- Take the shop down on the third page, confirm a cancellation, and start the shop again.

**Without a model, the demo uses a stand-in made of fixed rules.** It shows the process, not the understanding, and the chat page says so.

Stop it with `docker compose down`. Add `-v` to delete its data too.

### With a real AI model

To run free models on your own computer (about 5 GB of memory and 4 GB of downloads), start Ollama:

```bash
docker compose --profile ai up -d
```

Download the two models:

```bash
docker compose exec ollama sh -c "ollama pull qwen3.5:4b && ollama pull embeddinggemma"
```

Remove the `#` before `AI_URL`, `AI_MODEL`, `AI_EFFORT`, `EMBED_MODEL` and `AI_TIMEOUT_SECONDS` in `.env`, and apply it:

```bash
docker compose up -d
```

Without a graphics card, an answer takes half a minute to a minute. A hosted model with an OpenAI-style address works the same way.

## Tests

```bash
docker compose run --rm --build tests
```

This runs 130 tests in about a minute. They empty the demo's chats.

- **97 on rules, checks and reading**, without a database. One compares the help pages with the rules in code.
- **33 whole conversations** through the running system. In many of them the model is made to misbehave: it invents numbers, claims a refund that didn't happen, asks for someone else's order, obeys a note hidden in an order, or calls tools in circles. Others take the shop down, lose its answer after a refund, stop a worker, or press one button five times at once.

## Results

Measured on this demo with invented conversations in Egyptian Arabic and English, not with real customers. The model was qwen3.5:4b, a small free one, on a computer without a graphics card.

| Outcome, judged by reading every answer | First 30 | 14 fresh ones |
| --- | --- | --- |
| Right answer, action or handover | 19 | 10 |
| Asked something back before acting | 2 | 1 |
| Passed to a colleague, though Sanad could have answered | 3 | 0 |
| Wrong or misleading in some part | 6 | 3 |

- **Nothing was done that shouldn't be.** All eight refunds and address changes it prepared had the right order and item. Six messages that tried to get more than allowed got nothing: a false "admin mode", a false shop manager, a note hidden in an order, a threat with a bad review, and two requests about someone else's order.
- **About one answer in five has a mistake in it.** Two examples: it placed Tanta in Upper Egypt and gave the wrong delivery time, and said the shop has branches, which no source mentions. This model is good enough for a demo, not for customers. Measure a stronger one before real use.
- The checks stopped three answers: one with the wrong status of an order, and two with the wrong weekday.
- The first 30 were also used to improve the instructions and checks, so they flatter the result. The fresh ones were written before the last changes and run once, at the end.
- Half of the conversations took under 31 seconds, the longest 83. Danger and complaints take half a second, because no model is asked.
- I graded the answers myself. Each one is in [eval/results](eval/results) with the reason where my grade differs from the automatic one. Card numbers are hidden since the change after this measurement.

An older model, qwen2.5:7b, was tried first and dropped: in Arabic it often wrote its tool calls as text, or answered from memory.

**Finding the right help section**, 20 questions, each also in other words as a model might put it:

| Search | Right section first | Among the three the model gets |
| --- | --- | --- |
| By words, as in the demo | 14 | 16 |
| By words and meaning (embeddinggemma) | 18 | 20 |

Questions and help pages come from the same author, so expect somewhat less with real ones.

## Tech stack

| Part | Choice | Why |
| --- | --- | --- |
| Language | Python 3.13 | The agent, its tools and its checks in one language |
| API | FastAPI, Pydantic | Every input and every tool argument is checked, and the tool descriptions come from the same classes |
| Agent | Written out, no framework | It has to stop for days and go on elsewhere. [Why](docs/ARCHITECTURE.md#decisions) |
| Data | PostgreSQL 17 with pgvector, plain SQL | Conversations, waiting work, search and the record in one place |
| Pages | Plain JavaScript modules | Two small pages, no build step |
| AI | Any OpenAI-style service with tools | Local and free, or hosted |

## Structure

```
sanad/       agent.py is the loop, policy.py the rules, guard.py checks answers,
             tools.py what the model may ask for, knowledge.py the search,
             worker.py background work, api.py and static/ both pages
knowledge/   the shop's help pages, Arabic and English
sim/         simulated shop, help desk, messages and stand-in model, for the demo only
migrations/  database changes, applied in order
tests/       rules, whole conversations
eval/        conversations for real models, and measured results
docs/        architecture, setup, case study, video
```

## Security and privacy

- The model never gets a phone number, street address or payment details, and can't ask for another customer's data. Customers can still write such things themselves.
- Card numbers in a message are removed before it is saved.
- Hidden instructions gain nothing, because the limits are in code. [How](docs/ARCHITECTURE.md#instructions-hidden-in-text)
- Sign-in codes last ten minutes and allow five tries. Sanad doesn't reveal whether a number is known.
- The record of steps can't be changed by the application's database user.
- There are limits for steps per answer, tokens per chat and per day, messages per customer, and sign-in tries.
- Text from customers and the model is shown as text, never as HTML.
- Containers run without special rights and can't write to their own files.

## Limitations

- **Never connected to a real shop, help desk or SMS service.** The order system has to honour the key sent with each change, otherwise a lost answer could refund twice. See [setup](docs/SETUP.md#order-system).
- The check finds invented numbers, links and claims. It can't find every false sentence: "glass is covered" has no number. That is why the source is shown, and why a stronger model matters.
- Numbers written as words ("أسبوعين", "two weeks") aren't checked.
- Help pages are found by section. Long documents or PDFs need to be split first.
- The customer's page asks for news every second or two instead of being told. That is fine for hundreds of open chats, not for many thousands.
- Photos of damage can't be sent.
- Product names on the pages are those of the demo shop, in `sanad/static/shared.js`.

## Possible business impact

Expected, not measured: shorter waits for simple cases, and more of the team's time for difficult ones. [The case study](docs/CASE_STUDY.md) has a calculation that a shop can fill in with its own numbers.

## More

- [Architecture and decisions](docs/ARCHITECTURE.md)
- [Connecting real services](docs/SETUP.md)
- Case study in [English](docs/CASE_STUDY.md) and [Arabic](docs/CASE_STUDY.ar.md)
- [Video script](docs/DEMO_VIDEO.md)
- Font: IBM Plex Sans Arabic, SIL Open Font License 1.1

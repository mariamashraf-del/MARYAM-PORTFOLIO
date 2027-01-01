# Takeed: cash-on-delivery order confirmation

Takeed (تأكيد, "confirmation") asks customers on WhatsApp to confirm cash-on-delivery orders before they ship. It scores each order's risk, completes missing addresses, sends reminders, books the courier and hands the doubtful cases to a person.

This is a concept project. The shop, its customers and its orders are invented, and no real company used it.

![How the parts of Takeed connect](docs/architecture.svg)

## The business problem

In Egypt and the Gulf many people pay online shops in cash, at the door. Until then, the shop carries all the risk. A wrong phone number, an address without a building, or a buyer who changed their mind costs a trip out, a trip back, and stock that is away for days.

Common answers fall short:

- **Calling every customer** is slow, and the good customers are called too.
- **A "reply 1 to confirm" message** breaks when people write "خليه الخميس" or "عمارة ١٢ جنب الصيدلية".
- **Stopping cash on delivery** turns away the customers who have no other way to pay.

## The solution

1. An order arrives. An AI model splits the typed address into parts, and plain rules score the risk.
2. A known customer with a full address is confirmed without a question. Everyone else gets a WhatsApp message with three buttons.
3. The customer taps a button or writes in their own words. The AI turns the words into an intent and fields. Rules decide what happens.
4. A missing building number is asked for. A later day is noted, and the parcel waits. Silence leads to two reminders, never at night.
5. Confirmed orders go to the courier. High-risk orders, questions and anything unclear go to the office.
6. Deliveries and refusals come back and count in that customer's next risk score.

### Where AI is used, and where it isn't

AI has one job: reading free text. It does not decide, does not write to customers and cannot ship.

| Step | Done by | Why |
| --- | --- | --- |
| Understanding "مش موجود النهارده، بكره أحسن" | AI | Word lists can't cover everything people write. The model has to be good enough, though; see [Results](#results) |
| Splitting an address into parts | AI | People write addresses in any order |
| Scoring risk, choosing the next step | Rules | The office must be able to see why |
| Texts to customers | Fixed messages | An invented promise would be the shop's problem |

Every AI answer is checked. It must fit a fixed shape, and an address part that is not in the customer's own text is dropped. Below 60% confidence, or 80% for a cancellation, the customer is asked again.

A written yes or no is only carried out when the customer's own words show it, whatever the model says. Code works out which day "الخميس الجاي" is. This rule came from testing: a small model read "هرد عليكم" (I'll get back to you) as a yes, and was 95% sure.

## Run the demo

You need [Docker](https://docs.docker.com/get-docker/) with Compose, and nothing else. No accounts or keys.

Create the settings file with random secrets. It prints the office password:

```bash
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD":/app -w /app node:24-alpine node scripts/setup.mjs
```

On Windows, leave out the `--user` part. If you have Node.js, `npm run setup` does the same.

Start everything. The first start downloads about 1 GB and takes a few minutes:

```bash
docker compose up -d --build
```

![The office: an order that needs a person, with its risk, conversation and history](docs/images/office.webp)

![The sandbox: a shop, the customer's phone and the courier](docs/images/sandbox.webp)

| Open | What it is |
| --- | --- |
| http://localhost:8091 | The sandbox: place orders, answer as the customer, deliver parcels, cause problems |
| http://localhost:8090 | The office: orders, conversations, risk, decisions |
| http://localhost:5678 | n8n, to look at the workflows. It asks you to create a local account first |

If the office says that events are waiting, n8n is still starting. Nothing is lost.

Stop it with `docker compose down`. Add `-v` to delete its data too.

### Connect a real AI model

Without a model, the sandbox reads replies with word lists. The office page says so at the top. Any service with an OpenAI-style chat address works. Change these lines in `.env`, then run `docker compose up -d` again:

```
AI_URL=https://your-service.example/v1
AI_MODEL=name-of-the-model
AI_KEY=your-key
```

[docs/SETUP.md](docs/SETUP.md) covers local models, WhatsApp, a shop and a courier.

## Tests

You need Node.js 22.18 or later. Install the tools first:

```bash
npm ci
```

| Command | What it checks |
| --- | --- |
| `npm test` | 33 tests of the rules, messages, AI checks and input formats. Needs nothing running |
| `npm run test:e2e` | 21 scenarios against the running demo, about two minutes |
| `npm run eval` | How well the connected reader understands 60 replies. `MESSAGES=second-look` uses 22 others |
| `npm run check` | Types, and that the workflow files match the code |

The scenarios include duplicate webhooks, forged signatures, replayed calls, an AI that is down, talks nonsense or invents an address, a courier that is down or refuses, WhatsApp failures, orders hidden in customer messages, and twenty orders at once.

## Results

These were measured on this demo. They are not results from a real shop.

**Behaviour.** All 33 unit tests and all 21 scenarios pass on a clean database.

**Reading replies.** 60 invented replies in Egyptian Arabic, Franco-Arabic and English. Two small open models ran on an ordinary processor, without a graphics card:

| Reader | Meaning right | Address parts right | Days right | Wrongly confirmed or cancelled | Typical time |
| --- | --- | --- | --- | --- | --- |
| Word lists in the sandbox, no AI | 41 of 60 | 12 of 20 | 8 of 10 | 0 | under 0.1 s |
| gemma3:4b | 38 of 60 | 9 of 20 | 5 of 10 | 0, was 19 | 12 s |
| qwen2.5:7b | 42 of 60 | 11 of 20 | 9 of 10 | 0, was 14 | 13 s |

"Was" is before two rules were added because of this test: a yes or no must show in the customer's words, and code works out the dates. The new numbers apply those rules to the same recorded answers.

Rules made for one test can look better than they are, so 22 other replies were written afterwards:

| Reader | Meaning right | Wrongly confirmed or cancelled |
| --- | --- | --- |
| Word lists | 14 of 22 | 0 |
| gemma3:4b | 10 of 22 | 2 |
| qwen2.5:7b | 12 of 22 | 1 |

What this says:

- **These two small models are not good enough for a real shop.** They are no better than simple word lists.
- The rules stop most harmful mistakes, not all. One that got through was "تمام وزودوا واحد كمان" (fine, and add one more), read as a plain yes.
- A larger model has not been tested yet. Measure it with `npm run eval` before using it.

Every mistake is listed in [eval/results](eval/results).

## The workflow

Nine small n8n workflows. This one takes events from the inbox:

![The inbox workflow in n8n](docs/images/workflow-inbox.webp)

And this one handles a customer's message:

![The customer message workflow in n8n](docs/images/workflow-message.webp)

## Tech stack

| Part | Choice | Why |
| --- | --- | --- |
| Workflow | n8n 2.49 | The steps are visible, and someone who doesn't program can follow them |
| Rules | JavaScript in `logic/`, built into the n8n Code nodes | Rules inside a workflow editor can't be tested alone; these can |
| Hub and sandbox | TypeScript on Node.js 24, `pg`, `zod` | Signatures must be checked on the raw request, before n8n |
| Data | PostgreSQL 17 | Transactions, one queue per customer, and rules that hold even if a workflow is edited wrongly |
| Office page | HTML, CSS and JavaScript modules | One page does not need a framework |

## Structure

```
logic/       rules, messages and AI checks, with no outside calls
workflows/   build.mjs writes n8n/*.json from logic/
services/    hub (public), sandbox (demo only), shared
db/          schema, functions, access rights, demo customers
tests/       unit and end-to-end
eval/        test replies and measured results
docs/        architecture, setup, case study, video script
```

Change the rules in `logic/`, then run `npm run build:workflows` and `docker compose up -d --force-recreate n8n-import n8n`. Changes made in the n8n editor are overwritten at the next start.

## Security and privacy

- Only the hub needs to be public. n8n and the database stay inside.
- Calls from the shop, WhatsApp and the courier must be signed. Shop and courier calls also expire after five minutes.
- n8n's database user can only call eleven functions. It can't read or change a table directly.
- The AI receives the customer's text, our last question and the date. It gets no name, phone number, price or order number. Customers can still write such things themselves, so choose the service with care.
- Secrets live in `.env`, which git ignores. n8n keeps them encrypted.
- Names, phones, addresses and messages of finished orders are removed after 180 days.

## Limitations

- **Never connected to the real WhatsApp, a real shop or a real courier.** The requests follow WhatsApp's published format, and the sandbox checks the main rules, but only a live account can prove it.
- WhatsApp charges for some messages and must approve the templates. Check [the current prices](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) first.
- **No AI model good enough for live use has been tested.** Only two small ones were, and they fell short.
- The risk points are sensible guesses. A shop should tune them with its own history.
- The office has one shared password. A larger team needs accounts with roles.
- Voice notes and photos are not read. The customer is asked to write.
- The database files run only on the first start. Later changes need a migration.
- n8n is free to use inside your own business under its [Sustainable Use License](https://docs.n8n.io/sustainable-use-license/). Read it before offering n8n itself as a hosted service.

## Possible business impact

Expected, not measured: fewer parcels sent to people who won't take them, fewer trips that fail because of the address, and fewer calls for the team. [The case study](docs/CASE_STUDY.md) has a simple calculation that a shop can fill in with its own numbers.

## More

- [Architecture and decisions](docs/ARCHITECTURE.md)
- [Connecting real services](docs/SETUP.md)
- Case study in [English](docs/CASE_STUDY.md) and [Arabic](docs/CASE_STUDY.ar.md)
- [Video script](docs/DEMO_VIDEO.md)
- Font: IBM Plex Sans Arabic, SIL Open Font License 1.1

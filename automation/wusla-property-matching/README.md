# Wusla: from a message to a viewing

Wusla (وصلة, "a link") lets people describe a home the way they would tell a friend, in Arabic or English. It finds real listings, shows what fits and what doesn't, books a viewing, and hands the buyer to the right agent in the CRM with everything they said.

This is a concept project. The agency, homes, prices and agents are invented, and no real agency used it.

[Watch the demo](docs/demo.mp4), about one minute, with captions in Arabic and English.

![A message, what was understood, and the homes that fit](docs/images/results.webp)

## The business problem

"Something near a good school, not ground floor, up to 7 million, we can stretch a little." That is how people really ask. A search form has no field for most of it, so the message waits for an agent. Messages come from the website, WhatsApp and property portals, several agents may call the same person, or nobody does.

Common answers fall short:

- **Search filters** don't know "near a school" or "we can stretch", and a tick too many gives an empty page.
- **A chatbot on top of a language model** sounds good, and sometimes describes a home that doesn't exist.
- **A CRM** keeps leads in order, but somebody still has to read, match, share out and chase them.

## The solution

1. A buyer writes a message. Everything Wusla understood is highlighted in their own sentence, and can be removed with a click.
2. Firm conditions, such as price, area and rooms, are kept without exception. Softer wishes decide the order.
3. Homes are shown against the wishes in one table, including what is missing and how far a price is over budget.
4. Wusla asks one question at a time: the one that is expected to narrow the list most. Every button says how many homes remain.
5. If little fits, it shows which single change would open something, and how many homes that gives.
6. The buyer books a free hour with an agent who knows the area and speaks the language. HubSpot gets a contact, a deal and a note with the buyer's own words.
7. If the agent doesn't accept within 15 working minutes, the next one gets the lead.

Leads from WhatsApp and from property portals take the same way.

### Where AI is used, and where it isn't

| Step | Done by | Why |
| --- | --- | --- |
| Price, rooms, size, areas | Code | "4 مليون ونص" has one right answer |
| Wishes said plainly, like "near a school" | Word lists | Fast, and never missed on a bad day |
| Wishes that are only hinted at, like "my father uses a walker" | AI | People say them in endless ways |
| Filtering homes | SQL | A condition has to hold |
| Comparing wishes with descriptions | Vector search, optional | It finds "a home office" in an Arabic sentence about a study |
| Sentences about homes | The listing itself | Nothing is written by AI, so nothing can be invented |
| Choosing an agent | Rules | The team should be able to check it |

The AI has to quote the buyer. A wish that isn't in the message word for word is thrown away, and so is one that the buyer said they don't want.

## Run the demo

You need [Docker](https://docs.docker.com/get-docker/) with Compose, and nothing else. No accounts or keys.

Create the settings file with random secrets:

```bash
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD":/app -w /app node:24-alpine node scripts/setup.ts
```

On Windows, leave out the `--user` part.

Start everything:

```bash
docker compose up -d --build
```

| Open | What it is |
| --- | --- |
| http://localhost:8200 | The buyers' page, in Arabic and English |
| http://localhost:8201 | The other side: a simulated HubSpot, WhatsApp and property portal |

Book a viewing on the first page and watch it arrive on the second. In the demo, a minute of waiting lasts two seconds, so a lead nobody accepts moves on after 30 seconds.

![The lead in the simulated CRM](docs/images/crm.webp)

Stop it with `docker compose down`. Add `-v` to delete its data too.

### With a real AI model

The demo replaces the AI with word lists. To run free models on your own computer instead (about 5 GB of memory and 4 GB of downloads), start Ollama:

```bash
docker compose --profile ai up -d
```

Download the two models:

```bash
docker compose exec ollama sh -c "ollama pull gemma3:4b && ollama pull embeddinggemma"
```

Remove the `#` before `AI_URL`, `AI_MODEL`, `AI_TIMEOUT_SECONDS` and `EMBED_MODEL` in `.env`, and apply it:

```bash
docker compose up -d
```

Preparing the homes for search by meaning takes a minute or two the first time. Without a graphics card, an answer then takes 10 to 25 seconds.

## Tests

```bash
docker compose run --rm --build tests
```

This runs 80 tests in under a minute:

- **56 on reading, rules and checks**, without a database.
- **24 whole journeys** through the running demo. They include twelve people booking the same hour at once, thirty leads in the same second, a CRM and a WhatsApp that are down, an AI that is down, talks nonsense or invents wishes, webhooks that are forged, old or sent three times, and agents who never react.

## Results

Measured on this demo, not with real buyers. All messages are invented, in Egyptian Arabic, Franco-Arabic and English. "Direct" ones name the wish, like "near a school". "Indirect" ones only hint at it, like "نومي خفيف" (I'm a light sleeper).

| Wishes found | Direct, 36 messages | Indirect, 22 messages | Indirect, 14 more messages | Typical time |
| --- | --- | --- | --- | --- |
| Word lists only, as in the demo | 36 of 40 | 0 of 19 | 1 of 12 | under 0.1 s |
| gemma3:4b alone | 27 of 40 | 4 of 19 | 3 of 12 | 12 to 17 s |
| Word lists and gemma3:4b | 38 of 40 | 4 of 19 | 3 of 12 | the same |
| Word lists and gemma3:12b | not measured | not measured | 7 of 12 | 50 s |

- **Code and AI together do better than either.** That is why plain words are read in code first.
- **Indirect wishes are still hard.** Small free models miss most of them. For real use, take a larger or hosted model and measure it with your own messages.
- Wrong wishes: none in the direct messages, and one or two in each indirect set. Nothing that a buyer said they don't want was taken as a wish.
- "Must" was recognised in 2 of 6 cases and never invented. Missing one means a home is ranked lower instead of hidden.
- Price, rooms, size and areas are right in all 72 messages, but only after the mistakes these messages revealed were corrected. They no longer prove anything new about that part.
- The word lists and the messages come from the same author, which flatters the lists. The first indirect set was also used to improve the instructions for the model, and the second was written before those were tried.
- Times are from a computer without a graphics card.

**Search by meaning** (embeddinggemma): for 22 wishes, 16 had an answer among the test sentences. Wusla shows a sentence only above a similarity of 0.35. It showed 9, all right, and stayed silent on the other 13. The limit was chosen with these same wishes, so expect somewhat worse with new ones.

Every answer is in [eval/results](eval/results).

## Tech stack

| Part | Choice | Why |
| --- | --- | --- |
| Language | TypeScript 7 on Node.js 24 | One set of types for the page, the API and the CRM link. Runs without a build step |
| API | Hono, Zod | Small, and every input is checked |
| Data | PostgreSQL 17 with pgvector, plain SQL | Exact filters, vectors, bookings and jobs in one place |
| Page | React 19, Vite | The conversation and results change together |
| AI | Any OpenAI-style service | Local and free, or hosted |
| CRM | HubSpot API v3 and v4 | Widely used, with a free plan |

## Structure

```
shared/   types and labels used by every part
server/   certain.ts reads numbers and places, obvious.ts plain wishes,
          reader.ts asks the AI and checks it,
          search.ts filters and explains, leads.ts books and shares out,
          crm.ts and whatsapp.ts talk to services, worker.ts does what can wait
web/      the buyers' page
sim/      simulated services, for the demo only
db/       database changes, applied in order
tests/    rules, whole journeys
eval/     test messages and measured results
docs/     architecture, setup, case study, video
```

## Security and privacy

- Webhooks must be signed. Those from HubSpot and portals expire after five minutes.
- The AI gets the message and nothing else: no name, phone number or earlier messages. Visitors can still write such things themselves.
- Everything visitors write is escaped before it goes into a CRM note.
- A conversation opens with its link, which holds a random 122-bit number. Whoever has the link can read it. Names and phone numbers are never shown there.
- Each address may send 40 messages in five minutes, because every message costs an AI call.
- Conversations that lead to nothing are deleted after 90 days, and finished jobs after 30.
- The application's database user can't change the history of a lead or delete leads.
- Containers run without special rights and can't write to their own files.

## Limitations

- **Never connected to a real HubSpot, WhatsApp or portal account.** Addresses, fields and signatures follow HubSpot's own Node.js library, version 14.1.3, and Meta's published format. Only a live account can prove it.
- Homes come from a demo script. Importing and updating real listings depends on where an agency keeps them, and isn't part of this project.
- "Near a school" is what the listing says. Wusla doesn't measure distances on a map.
- It knows eight areas of Greater Cairo. More are added in `shared/` and `server/certain.ts`.
- Prices in words, such as "ستة مليون", work. Unusual spellings may not, which is why everything understood is shown.
- The page waits for the AI before it answers. With a slow model, that is a long wait.
- Viewings are booked in Wusla's own calendar. Agents' other appointments aren't known.
- Buyers get no confirmation message after booking on the website, and can't cancel there. They see the time on the page, and the agent calls.
- If WhatsApp accepts a message and the connection breaks before its answer, the message is sent again. The same can happen with a note in HubSpot, but not with a contact or a deal.

## Possible business impact

Expected, not measured: faster first answers, fewer forgotten leads, and agents who start a call knowing what the buyer wants. [The case study](docs/CASE_STUDY.md) has a calculation that an agency can fill in with its own numbers.

## More

- [Architecture and decisions](docs/ARCHITECTURE.md)
- [Connecting real services](docs/SETUP.md)
- Case study in [English](docs/CASE_STUDY.md) and [Arabic](docs/CASE_STUDY.ar.md)
- [Video script](docs/DEMO_VIDEO.md)
- Font: Rubik, SIL Open Font License 1.1

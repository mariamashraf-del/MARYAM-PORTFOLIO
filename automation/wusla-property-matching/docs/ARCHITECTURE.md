# Architecture

![How the parts of Wusla connect](architecture.svg)

## One message

```mermaid
sequenceDiagram
  participant B as Buyer
  participant W as API
  participant A as AI
  participant D as PostgreSQL
  B->>W: "3 bedrooms in New Cairo up to 7 million, near a school"
  W->>W: Read budget, rooms and area in code
  W->>A: The message only
  A-->>W: Quote "near a school", feature school
  W->>W: Is the quote really in the message? Is it wanted?
  W->>D: Homes that meet every firm condition
  D-->>W: Homes with their sentences
  W->>W: Order, reasons, best next question
  W-->>B: Highlights, table, one question
```

## The life of a lead

```mermaid
stateDiagram-v2
  [*] --> offered: a viewing or a callback
  offered --> offered: no reaction, next agent
  offered --> accepted: the agent moves the deal on
  offered --> unassigned: everyone had a chance
  unassigned --> accepted: a manager chooses someone
  accepted --> lost: closed in the CRM
  offered --> lost
```

## Decisions

**Code reads first, AI adds.** Numbers, places and plainly said wishes are read in code. The AI only points at words for the rest, and can't read the same words differently. If it is down, the search still works, and the page says that something may be missing.

**Firm and soft.** Price, area, type, rooms, size and floor are conditions. Other wishes only change the order, unless the buyer says "must" and the AI marks the same wish. Hiding a good home because of a misread wish would be worse than showing it lower.

**"We can stretch a little" is ten percent.** It is one number in `search.ts`. A home over budget always says by how much.

**The next question is calculated.** For every open point, Wusla works out how many homes would be left on average, and asks the one with the fewest.

**The CRM is the agents' workplace.** They accept, move and close leads in HubSpot and need no second tool. Wusla writes the stage once and then leaves it to them.

**Contacts and deals are written by our own number** ("upsert"). If a worker dies halfway, the next try finds the same records instead of making new ones.

**A job describes what to bring up to date, not what to write.** "Tell the CRM about lead 12" reads the lead when it runs, so an old job can't overwrite newer facts.

**Sharing out is done one lead at a time.** Thirty leads in one second would otherwise all see the same agent as the least busy.

## When something fails

| What fails | What happens |
| --- | --- |
| The AI is down or answers nonsense | Numbers, places and plain words still work, and the agent gets the full message |
| The AI invents a wish | It isn't in the message, so it is dropped |
| Search by meaning is down | Words are compared instead |
| HubSpot is down or busy | Up to eight tries with growing pauses, longer if HubSpot asks for it |
| HubSpot refuses for good | The lead stays in Wusla, and `/healthz` counts it under `given_up` |
| Two people book the same hour | The database accepts one. The other chooses again |
| An agent doesn't react | After 15 working minutes the next one gets the lead. Nights and days off don't count |
| A webhook arrives three times | It counts once |
| A worker stops in the middle | Its job is free again after two minutes |

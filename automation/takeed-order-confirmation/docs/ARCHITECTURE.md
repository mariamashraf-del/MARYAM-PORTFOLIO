# Architecture

![How the parts of Takeed connect](architecture.svg)

## One message, step by step

```mermaid
sequenceDiagram
  participant C as Customer
  participant W as WhatsApp
  participant H as Hub
  participant D as PostgreSQL
  participant N as n8n
  participant A as AI model
  participant K as Courier
  C->>W: "عمارة ٢٢ الدور الخامس"
  W->>H: Signed webhook
  H->>H: Check the signature
  H->>D: Store the event once
  H-->>W: 200, at once
  H->>N: Wake up
  N->>D: Take the next event for this customer
  N->>A: Only the text
  A-->>N: Intent and address parts
  N->>N: Check the answer, apply the rules
  N->>D: Save the decision and the audit line
  N->>W: "اتأكد وهيتشحن"
  N->>K: Book, with an idempotency key
  K-->>N: Tracking number
  N->>D: Shipped
```

## The life of an order

```mermaid
stateDiagram-v2
  [*] --> new
  new --> awaiting_customer: ask
  new --> confirmed: low risk, known customer
  new --> needs_review: customer doesn't want messages
  awaiting_customer --> confirmed: yes, and a full address
  awaiting_customer --> cancelled: no
  awaiting_customer --> needs_review: question, unclear, silent, high risk
  needs_review --> confirmed: approved
  needs_review --> awaiting_customer: ask again
  needs_review --> cancelled
  confirmed --> shipped
  confirmed --> needs_review: courier refuses
  confirmed --> cancelled
  shipped --> delivered
  shipped --> refused
```

The table `order_moves` holds these steps. The database refuses any other, even if a workflow is changed by mistake.

## Decisions

**Store first, think later.** The hub saves each event before anything acts on it. If n8n stops, orders wait in the database and continue when it returns. This happened by accident during development, when n8n was down for the first test order.

**One line per customer.** Two quick messages from one person are handled in order. Different customers are handled side by side.

**Decide once.** The decision is stored with its event. If sending the message fails afterwards, the retry sends the same message and does not decide again.

**Nothing happens twice.**

| Risk | Protection |
| --- | --- |
| The shop or WhatsApp sends a webhook again | The event's own number is unique |
| A retry sends a message again | The message is reserved under a unique key before it is sent |
| A retry books a second parcel | The courier gets an idempotency key |

There is one gap. If WhatsApp accepts a message and the connection breaks before its answer arrives, the retry sends it again. WhatsApp offers no key to prevent that.

**Rules in files.** `workflows/build.mjs` copies the rules from `logic/` into the n8n nodes. The same code runs in the tests and in the workflow.

## When something fails

| What fails | What happens |
| --- | --- |
| The AI is down, slow or answers nonsense | Buttons still work. Written replies go to a person, with the reason |
| The AI invents part of an address | The part is dropped, because it is not in the customer's text |
| The AI takes a doubtful reply for a yes or a no | It is not carried out unless the customer's words show it. The customer gets the buttons again |
| WhatsApp is down | Three tries with longer waits, then a person |
| WhatsApp can't deliver | The office is asked to call |
| The courier is down | Four tries with growing waits, then a person |
| The courier refuses | A person gets the order with the courier's reason |
| n8n stops in the middle | The event is free again after two minutes |
| n8n is down | Events wait. The office page shows how many and for how long |

## Growing

n8n can run in queue mode with several workers. Events are taken with `for update skip locked`, so workers don't collide. The hub keeps its state in the database, apart from the limit on sign-in tries, so several copies can run behind a load balancer.

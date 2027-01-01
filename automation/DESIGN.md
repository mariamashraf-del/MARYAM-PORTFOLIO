# The design of the five projects

Each project was chosen for a different *kind* of automation problem, not only a different industry.

| | Takeed | Makan | Wusla | Sanad | Mizan |
| --- | --- | --- | --- | --- | --- |
| **Area** | E-commerce | Clinics | Real estate | Customer service | Operations |
| **Core difficulty** | A conversation that can take days | Many people racing for one slot | Messy wishes, exact stock | An agent that acts, safely | Documents that must add up |
| **Starts with** | An order | A cancellation | A buyer's message | A customer's question | An email with a PDF |
| **AI does** | Reads replies and addresses | Reads replies | Turns wishes into criteria, explains matches | Plans, looks things up, uses tools | Reads invoices of any layout |
| **AI must never** | Ship or cancel | Give medical advice, or see why someone is a patient | Invent a property | Refund without approval | Calculate or approve |
| **Main technology** | n8n | Python, FastAPI | TypeScript | Python, agent loop | Python, data pipeline |
| **Data** | PostgreSQL | PostgreSQL with locks and timers | PostgreSQL with vector search | PostgreSQL with documents and vectors | PostgreSQL, Google Sheets |
| **Connects to** | Shop, WhatsApp, courier | Clinic calendar, WhatsApp | Web form, WhatsApp, CRM | Chat, help desk, order system | Email, accounting, Sheets |
| **Level** | Medium | Medium to advanced | Advanced | Very advanced | Very advanced |

## 1. Takeed: confirm before shipping

**Problem.** Cash-on-delivery orders are refused, or the courier can't find the address.
**Solution.** A WhatsApp conversation confirms the order, completes the address and passes risky cases to a person.
**Why n8n.** The process is a chain of visible steps between outside services. The shop's own team can follow it and adjust it.

## 2. Makan: fill the empty slot

**Problem.** A patient cancels at nine for eleven o'clock. The reception has a waiting list, but no time to call twenty people.
**Solution.** Makan offers the slot to suitable patients in small rounds, each with a deadline. The first yes gets it, and the others are told at once.
**Why Python and no workflow tool.** The hard part is timing and fairness: two people saying yes in the same second, offers that expire, a patient who answers late. That needs transactions and tests, not a drawing.
**What the demo shows.** A race between several patients for one slot, and never a double booking.

## 3. Wusla: from a message to a viewing

**Problem.** "Something near a good school, not ground floor, up to 6 million, we can stretch a little." No search form takes that, so the message waits for an agent.
**Solution.** The wish becomes firm criteria and soft preferences. Wusla finds real listings, says what fits and what doesn't, asks one useful question, and gives the buyer to the right agent in the CRM.
**Why TypeScript.** It is a long-running web service with typed contracts between the chat, the search and the CRM.
**What makes it different.** Firm criteria are searched with SQL and can't be bent by the AI. Meaning-based search only ranks what is left. Every sentence about a property comes from its record.

## 4. Sanad: an agent with limits

**Problem.** A chatbot that only answers questions doesn't solve much. One that can act might refund the wrong person.
**Solution.** An agent that answers from the company's documents with sources, looks up orders, and prepares actions. Small ones follow a written policy. Larger ones wait for an employee's approval.
**Why an agent.** The order of steps depends on the question, so it can't be drawn beforehand.
**What makes it very advanced.** Permissions for every tool, approval that pauses and resumes the work, protection against instructions hidden in messages and documents, a limit on cost, and an evaluation suite that runs before any change goes live.

## 5. Mizan: invoices that add up

**Problem.** Suppliers send invoices in every layout. Someone types them in, compares them with the order and the delivery, and sometimes pays twice.
**Solution.** Mizan reads the invoice, checks the sums, compares three documents line by line, finds likely duplicates, and sends only the differences to a person. A weekly report goes to Google Sheets and email.
**Why Python.** It has the best tools for PDFs and data.
**What makes it very advanced.** Every extracted number keeps its place on the page, so a reviewer sees where it came from. Calculations use exact decimals and plain code, never the AI.

## Shared standards

Nothing is shared in code, so each project can stand alone. All of them follow the same rules:

- The demo runs on one computer, without paid services or accounts. Simulated services say that they are simulated.
- AI output is checked before use, and the system still works, more slowly, without AI.
- Secrets stay in `.env`, which is never uploaded.
- Tests cover failures, not only the normal path.
- Expected benefits and measured results are never mixed.

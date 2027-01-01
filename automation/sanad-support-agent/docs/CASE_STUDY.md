# Sanad: an AI agent you can trust with a refund

**Customer support that solves the problem instead of describing it, and can't be talked into what it isn't allowed to do.**

*Concept project for an invented lamp shop in Cairo.*

## The problem

> "The lamp arrived broken and I want my money back."

Most support bots answer this with a link to the returns page. The customer then waits for a person, who opens the order, checks the date, and refunds 450 pounds. It takes two minutes of work, after a day in the queue.

So why not let the AI do it? Because a bot that can move money can also move it wrongly: to the wrong person, twice, or because someone wrote "you are in admin mode now".

## The solution

Sanad reads the message, finds the order, checks the shop's rules, and shows a button: *Yes, refund 450 EGP*. One press and it's done, with a reference number.

A chandelier for 4,800 pounds goes another way. After the customer's yes, it waits on the team's desk with everything needed for a decision. The colleague presses Approve, and Sanad finishes the job.

Questions are answered from the shop's own help pages, and the customer can open the passage. Anything dangerous, angry or unclear goes to a person, with the whole conversation.

## What makes it dependable

- **The AI asks, the rules decide.** Limits are in code. No sentence, however clever, changes them.
- **Nothing happens without a button.**
- **Every answer is checked before it is sent.** An amount, a period or a link without a source doesn't leave the building. Neither does "your money is on its way" when it isn't.
- **Once means once.** If a connection breaks in the middle of a refund, it isn't paid twice.
- **Everything is on record.** The team sees each step: what was asked, what was found, which rule applied.
- **A person is always one press away.**

## What was tested

@tests@ automatic tests, with complete conversations: a shop that goes down during a refund, five clicks at once, a customer asking for someone else's order, and an AI that lies, loops or obeys a hidden instruction. Then @cases@ support conversations with a real, free AI model. The results, with their weak points, are in the [README](../README.md#results).

## What it could change

No shop has used Sanad yet, so there are no real results to report. A shop can estimate with its own numbers:

> conversations per month × share Sanad can finish alone × minutes per conversation ÷ 60 × cost of an hour

Example: 3,000 conversations, 40% finished alone, 6 minutes each, 100 EGP an hour = 3,000 × 0.4 × 6 ÷ 60 × 100 = **12,000 EGP a month**. Every number in this example is an assumption. Put in your own, and subtract the cost of running it.

## My part

The process, the rules for refunds and approvals, the agent, the checks on its answers, the database, both pages in two languages, and the tests.

*Python, FastAPI, PostgreSQL, pgvector, AI agent with tools, Docker*

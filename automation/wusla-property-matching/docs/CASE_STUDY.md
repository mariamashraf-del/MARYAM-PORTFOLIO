# Wusla: describe the home, see the match

**A property assistant that understands how people really ask, and never describes a home that doesn't exist.**

*Concept project for an invented agency in Cairo.*

## The problem

> "3 bedroom flat in Maadi or Heliopolis up to 7 million, we can stretch a little. Near a good school, sunny, not ground floor."

Every agent understands this at once. Search forms don't. So the message waits until someone has time, and by then the buyer has written to three other agencies.

## The solution

Wusla reads the message and highlights what it understood. Anything wrong can be removed with a click. Then it shows a table: homes on one side, wishes on the other. You see why one home stands above another, what is missing, and how far a price is over budget.

One button books a viewing with an agent who knows the area. The agent finds the buyer in HubSpot, with their own words, the homes they saw and the time of the viewing. If that agent is busy, the next one gets the chance.

## What makes it dependable

- **It can't invent a home.** Every sentence about a home comes from its listing.
- **A budget is a budget.** Firm conditions are never bent. If the buyer said they can stretch, the page says by how much.
- **It asks one useful question**, chosen by calculation, not ten.
- **No lead is forgotten.** Leads nobody accepts move on, and the last stop is the whole team.
- **It works without AI too**, with less understanding, and says so.

## What was tested

@TOTAL@ automatic tests, including @E2E@ complete journeys: twelve people booking the same hour, services that are down, and an AI that makes things up. The results, with their weak points, are in the [README](../README.md#results).

## What it could be worth

No agency has used Wusla, so there are no results to report. An agency can estimate its own:

> leads a month × share that gets no answer in time today × share of those that Wusla could save × share of answered leads that buy × commission

For example, 400 leads, 25% answered too late, half of those saved, 1% buying and 60,000 EGP commission gives 400 × 0.25 × 0.5 × 0.01 × 60,000 = **30,000 EGP a month**. Every number in this example is made up. Replace them with your own, and subtract the running costs.

## What I did

Process design, matching rules, database, API, AI checks, HubSpot and WhatsApp links, the page in two languages and the tests.

*TypeScript, Node.js, PostgreSQL with pgvector, React, HubSpot API, WhatsApp Cloud API format, any OpenAI-style AI model, Docker*

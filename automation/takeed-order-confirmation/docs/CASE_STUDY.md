# Takeed: ship only the orders people want

**A WhatsApp assistant that confirms cash-on-delivery orders before they leave the warehouse.**

*Concept project for an invented home-goods shop in Cairo.*

## The problem

When a customer pays at the door, the shop pays for everything before that. If nobody opens, if the address has no building number, or if the buyer changed their mind, the shop pays for the trip twice and its stock is on the road for days.

Calling every customer works, but it takes hours, and the loyal customers are called as well.

## The solution

Takeed writes to the customer on WhatsApp as soon as the order comes in. One tap confirms it. If the customer writes instead, Takeed understands that too:

> **Shop:** تمام. ناقصنا رقم العمارة أو علامة مميزة عشان المندوب يوصلك.
> **Customer:** عمارة ٢٢ الدور الخامس جنب الصيدلية
> **Shop:** تمام، طلبك اتأكد وهيتشحن.

The team only sees orders that need a person: a question, a refusal history, a reply that wasn't clear. Each one comes with the reason and the whole conversation.

## What makes it dependable

- **The AI reads, it doesn't decide.** Clear rules choose what happens. The AI can't ship, cancel or promise anything.
- **Good customers aren't bothered.** People who accepted earlier deliveries are not asked again.
- **Nothing gets lost.** When a service goes down, orders wait and then carry on.
- **Nobody is messaged at night.**

## What was tested

Twenty-one complete scenarios run against the working system, from a simple "yes" to an AI that invents an address. The AI part was measured on its own. Two small free models misread many replies, and that led to a rule: no order ships or gets cancelled on the AI's word alone. A stronger model still has to be tested before real use. The numbers are in the [README](../README.md#results).

## What it could be worth

No shop has used Takeed, so there are no savings to report. A shop can estimate its own:

> orders a month × share refused at the door × cost of a failed trip × share that a question beforehand would prevent

For example, 1,000 orders, 20% refused, 80 EGP a trip and a quarter prevented gives 1,000 × 0.20 × 80 × 0.25 = **4,000 EGP a month**. Every number in this example is made up. Replace them with your own, and subtract the cost of the messages and the AI.

## What I did

Process design, n8n workflows, database, API, security, AI checks, the office page and the tests.

*n8n, PostgreSQL, TypeScript, WhatsApp Cloud API format, any OpenAI-style AI model, Docker*

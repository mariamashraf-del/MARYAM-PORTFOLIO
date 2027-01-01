# Mizan: every invoice checked, only the odd ones on your desk

*A concept project for an invented coffee company in Cairo.*

## The problem

A café buys milk, cups, beans and cakes from a dozen suppliers, and every one of them sends a different invoice. Someone has to type them in, find the order, ask the store what arrived, and check the sums.

On a busy day that check is skipped. Then a cup that should cost 1.15 costs 1.35, on 5,000 cups. An invoice comes twice, once as "DR-2231" and once as "DR 2231". Or an email arrives with a new bank account that belongs to someone else.

## The solution

Suppliers keep doing what they do: they send an email. Mizan reads the invoice, in Arabic or English, as a PDF or as a scanned page. It compares each line with what was ordered and what arrived, and checks every sum.

If everything fits, the invoice is approved and appears in Google Sheets. If not, it waits with the difference marked in red, right on the paper. One press opens a finished letter to the supplier that explains what is wrong. When the corrected invoice comes in, Mizan links the two.

## Why you can rely on it

- **No made-up numbers.** The AI may only point at a place on the page. The number itself is read from the paper, and the sums have to prove it.
- **If it isn't sure, it says so.** An unclear figure stays open, and a person clicks on the right place.
- **Nothing is approved twice**, even if two copies arrive in the same second.
- **A new bank account never goes through quietly.** Only the manager can accept it, after a call, and the payment list still shows the account you already had.
- **It pays nothing.** People keep that step.
- **Every decision is on record**, with a name and a reason.

## What was tested

110 automatic tests cover, among other things, four copies at once, two people approving the last pieces of one order, services that stop working, damaged files, and an AI that points at the wrong numbers.

Reading was measured with 52 invented invoices. 40 were read completely, 10 were left partly open for a person, and 2 scanned ones had a wrong value. The details, including the weak points, are in the [README](../README.md#results).

## What it could change

No company has used Mizan, so there are no real results to report. You can estimate with your own numbers:

> invoices per month × share that needs no person × minutes per invoice ÷ 60 × cost of an hour

Example: 400 invoices, 60% without a person, 12 minutes each and 120 EGP per hour give 400 × 0.6 × 12 ÷ 60 × 120 = **5,760 EGP a month**, before the cost of running it. All numbers in this example are assumptions. Overcharges that are found come on top, and nobody can know them in advance.

## My part

The process, the rules for reading and comparing, the way AI is used, the database, the page in two languages, and the tests.

*Python, FastAPI, PostgreSQL, OCR, IMAP and SMTP, Google Sheets API, AI with verification, Docker*

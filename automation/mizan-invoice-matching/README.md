# Mizan: invoices that add up

Mizan (ميزان, "scales") receives supplier invoices by email, reads them in Arabic and English, and compares every line with the order and the delivery. What fits is approved. What doesn't goes to a person, with the place marked on the paper.

This is a concept project. The coffee company, its suppliers and all invoices are invented, and no real company used it.

[Watch the demo](docs/demo.mp4), about a minute and a half, with captions in Arabic and English.

![An invoice with a changed bank account, marked in red](docs/images/invoice.webp)

## The business problem

Every supplier's invoice looks different. Someone types the numbers in, looks for the order, asks the store what arrived, and checks the sums. When there is no time, invoices are paid on trust. Then these slip through:

- a price that is a little higher than agreed
- goods that were invoiced but never arrived
- the same invoice sent twice, with the number written differently
- a false email that says "our bank account has changed"

Reading invoices with AI alone brings a new problem: a model can write down a number that isn't on the page, and it looks just as convincing as a right one.

## The solution

1. Suppliers send invoices to one address, as PDF or as a scanned page. They can also be uploaded.
2. Mizan reads the words and remembers the place of each one on the page.
3. It finds the invoice number, date, lines and totals. For a layout it doesn't know, AI points to the right places.
4. It compares price, quantity, sums, VAT, bank account and earlier invoices with the company's own records.
5. If everything fits and the total is at most 20,000 EGP, the invoice is approved and written to Google Sheets.
6. If not, a person sees the difference in red. They approve with a reason, reject, or send a prepared letter to the supplier. The corrected invoice then replaces the first one.
7. Every Sunday, a report goes to the sheet and by email.

**Mizan never pays anything.** It makes a list of approved invoices. The bank account in that list always comes from the company's records, never from the invoice.

### Where AI is used, and where it isn't

| Step | Done by | Why |
| --- | --- | --- |
| Reading a scanned page | OCR on your own computer | The page is a picture |
| Finding the fields | Rules first. AI only for unknown layouts | Rules are fast, free and repeatable |
| Writing down a number | Code, from the page | **AI answers with the number of a word, never with an amount** |
| Checking what was found | Arithmetic | Quantity × price, sums and VAT prove a reading right |
| Comparing, duplicates, limits | Code | There is one right answer |
| Accepting a difference | People | Somebody has to be responsible |

If the AI is off or wrong, nothing is lost: a person clicks on the missing numbers on the page.

## Run the demo

You need [Docker](https://docs.docker.com/get-docker/) with Compose, and nothing else. No accounts or keys.

Create the settings file with random secrets. It prints the password:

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
| http://localhost:8500 | Mizan. Sign in as `hana` (accountant) or `tarek` (finance manager) |
| http://localhost:8501 | The world around it: send invoices as a supplier, see the sheet and all letters, stop a service |

Things to try, in this order:

- Send the first two invoices. They are approved within seconds.
- Send the one with the higher price, and ask for a correction. Then send the corrected one.
- Send the one with the new bank account, and try to approve it as `hana`.
- Press a wrong or missing value, then click on the right place on the paper.
- Stop the ordering system, send an invoice, and start it again.

**Without a model, the demo uses a stand-in made of fixed rules.** It knows one unusual layout, the bakery's. Everything else in the demo is read by rules and OCR, which are real.

Stop it with `docker compose down`. Add `-v` to delete its data too.

### With a real AI model

To run a free model on your own computer (about 5 GB of memory and a 3.3 GB download), start Ollama and fetch the model:

```bash
docker compose --profile ai up -d
```

```bash
docker compose exec ollama ollama pull qwen3.5:4b
```

Remove the `#` before `AI_URL`, `AI_MODEL`, `AI_EFFORT` and `AI_TIMEOUT_SECONDS` in `.env`, and apply it:

```bash
docker compose up -d
```

## Tests

```bash
docker compose run --rm --build tests
```

This runs 110 tests in about two minutes. They add invoices to the demo's data.

- **83 on reading, proving and comparing**, without other services. They include all sample invoices, damaged files, and a model that points at the wrong places.
- **27 through the running system**, with a real mail server and two workers: four copies of an invoice at the same moment, two people approving the last pieces of one order, services that are down, a worker that dies while reading, and a history that can't be rewritten.

## Results

Measured with 52 invented invoices, 15 of them scanned. Their layouts come from me, not from real suppliers. The model was qwen3.5:4b, a small free one, on a computer without a graphics card.

| Layouts | Invoices | Read completely and right | Something left open for a person | A wrong value |
| --- | --- | --- | --- | --- |
| The rules were made for them | 24 | 20 | 4 | 0 |
| Written later, then used to improve the code | 20 | 14 | 6 | 0 |
| Written last, measured once | 8 | 6 | 0 | 2 |

- **Both wrong values are from scans.** In one invoice number, the letter O took the place of a zero. Everything else on that invoice was right, so this mistake would go unnoticed. Since then, such look-alikes count as the same when Mizan looks for duplicates. In the other, the total was misread. That invoice stops anyway, because a line couldn't be read.
- **None of the 37 PDFs with real text had a wrong value.** In two of them, the lines were left open.
- **Scans with Arabic figures (١٢٣) can't be read well.** Both went to a person, almost empty. PDFs with Arabic figures work.
- Without AI, 33 of 52 were complete. With it, 40.
- In the very first run with the model, before the last improvements, 32 of the first 44 were complete and 3 had a wrong value.
- A PDF takes about half a second, a scan between one and two. When the model is asked, it usually takes about 20 seconds, and up to 40.

Every result is in [eval/results](eval/results). To measure again:

```bash
docker compose run --rm --build tests python -m eval.run
```

Add `--ai` to include the model from `.env`.

## Tech stack

| Part | Choice | Why |
| --- | --- | --- |
| Language | Python 3.13 | The best tools for PDFs, and exact decimals |
| Reading | pdfplumber, pypdfium2, Tesseract | Free, and nothing leaves the computer |
| API | FastAPI, Pydantic | Every input is checked |
| Data | PostgreSQL 17, plain SQL | Invoices, waiting work and history in one place, with locks where it matters |
| Email | IMAP and SMTP | Works with any mailbox |
| Report | Google Sheets API | Where accounts teams work already |
| Page | Plain JavaScript modules | One page, no build step |
| AI | Any OpenAI-style service | Local and free, or hosted |

## Structure

```
mizan/       reader.py words and places, finder.py the rules, pointer.py the AI,
             matching.py comparing, desk.py the life of an invoice,
             intake.py the mailbox, worker.py background work, api.py and static/ the page
sim/         simulated ordering system, sheet and stand-in model, for the demo only
samples/     13 invented invoices and the data behind them
migrations/  database changes, applied in order
tests/       rules, and the whole system
eval/        52 invoices for measuring, and the results
docs/        architecture, setup, case study, video
```

## Security

- Files are opened in a process of their own, without passwords or keys, with limits on memory, time and pages.
- A changed bank account can only be accepted by the manager, after confirming a call. Mizan doesn't change the record, and doesn't offer to discuss it by email.
- Letters go to the address in the records, not to the sender.
- The same invoice can't be approved twice. The database refuses it, whatever the code does.
- Before an approval, everything is compared again. If something has changed since the page was opened, nothing is approved.
- The history can't be changed by the application's database user.
- Text from invoices is shown as text, never as HTML, and can't become a formula in the sheet. Original files only open as downloads.
- The AI has no tools. Hidden instructions in an invoice can at most make it point at a wrong number, which the sums then refuse.

## Limitations

- **Never connected to a real mailbox, Google Sheet or ordering system.** The mail server in the demo is real, the other two are simulated. See [setup](docs/SETUP.md).
- A misread letter in an invoice number has no sum that reveals it. On scans, look at the number.
- Only invoices in EGP with one VAT rate. Discounts, delivery fees and withholding tax show up as a difference, and a person decides.
- One order per invoice. Credit notes go to a person.
- Dates are read as day first. Handwriting isn't read.
- Invoices from Egypt's e-invoicing system arrive there as data. Reading that directly would be better than reading a PDF, and isn't part of this.
- At most 12 pages and 10 MB per file.

## Possible business impact

Expected, not measured: less typing, and fewer invoices that are paid too high or twice. [The case study](docs/CASE_STUDY.md) has a calculation to fill in with your own numbers.

## More

- [Architecture and decisions](docs/ARCHITECTURE.md)
- [Connecting real services](docs/SETUP.md)
- Case study in [English](docs/CASE_STUDY.md) and [Arabic](docs/CASE_STUDY.ar.md)
- [Video script](docs/DEMO_VIDEO.md)
- Font: Readex Pro, SIL Open Font License 1.1. OCR data: Tesseract, Apache License 2.0

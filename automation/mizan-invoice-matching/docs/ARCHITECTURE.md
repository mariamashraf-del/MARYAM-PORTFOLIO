# Architecture

![Architecture](architecture.svg)

## One invoice, from start to end

1. `intake.py` looks into the mailbox, without changing anything there. The file and the number of the last email are saved together, so a crash in between loses nothing.
2. A worker opens the file in a separate process (`reader.py`). It returns words with their places and a picture of each page. Pages without text go through OCR.
3. `finder.py` looks for labels and table titles in Arabic and English. Every value keeps the numbers of the words it came from.
4. If something important is missing, `pointer.py` shows the AI the text with a mark at every figure. It answers with marks. The code reads the figures itself.
5. Sums decide whether a doubtful reading is accepted.
6. `matching.py` compares with the order, the delivery, the supplier's record and earlier invoices. It gets plain data and returns a list of differences, so it is easy to test.
7. `desk.py` approves, or hands the invoice to a person. An approval and its row for the sheet are saved in one step.
8. Workers write the row, send letters and make the weekly report.

## Decisions

**AI points, code reads.** A model that writes "12,312.00" may be right or may have made it up, and both look the same. A model that answers "word 53" can only be wrong in a way that can be checked: the word is on the page, and it has to fit the sums. In the measurement, the small model often pointed one place beside the right figure. With amounts, the sums catch that. An invoice number has no such check.

**Sums are the proof.** Invoices carry their own check: quantity × price gives the line, lines give the net, net and VAT give the total. A scan that reads 1.55 as 155 fails that check, and a second look at the same spot finds the point again. If nothing proves a doubtful figure, it stays open. An open field costs a click, a wrong one can cost money.

**A wrong sum on the paper must stay visible.** The proof only fills gaps. What was clearly read next to its label isn't replaced by what would fit better.

**Rules before AI.** Rules read most layouts in half a second, for free, and the same way each time. The model takes 20 seconds or more on a normal computer.

**Every value has a place.** That makes checking quick for people: they look where the red mark is. It also makes correcting safe: clicking on a word leaves no room for typing mistakes, and the next person can see where the value came from.

**Invoices of one supplier, or of one order, wait for each other.** Two copies that arrive at the same moment could otherwise both find that they are the first. Database locks prevent that, and a unique index would still refuse the second approval.

**The bank account comes from the records.** Changed accounts in emails are a common kind of fraud. Mizan shows the difference and never acts on it.

**A fixed row in the sheet.** Google Sheets has no protection against adding a row twice. So every invoice gets its row number in the database first, and writing it again changes nothing.

**Exact decimals everywhere.** With ordinary computer fractions, 0.1 + 0.2 isn't 0.3. That is enough to make a correct invoice look wrong.

## Who may approve

| Situation | Who |
| --- | --- |
| Everything fits, up to 20,000 EGP, nothing corrected by hand | Mizan |
| A difference in price, quantity or sums | Accountant, with a reason |
| 20,000 to 50,000 EGP | Accountant |
| Above 50,000 EGP, possible duplicate | Manager |
| Changed bank account | Manager, after a call |
| Missing values, unknown supplier or order | Nobody, until that is solved |
| The number is already approved | Nobody |

## When something goes wrong

| What happens | What Mizan does |
| --- | --- |
| The AI is down, or points at nonsense | The fields stay open for a person |
| The ordering system is down | The invoice waits. Nothing is approved without it |
| The sheet or mail server is down | Tries again with longer pauses. An approval stays valid |
| A file is damaged, locked or too long | A person gets it with the reason |
| A file crashes the reader | After three tries, a person gets it |
| A worker dies | Its lease runs out and another takes over |
| The same file comes again | It is kept and linked, but not read again |
| Another invoice was approved in the meantime | The approval is refused and the new difference shown |
| An email goes out twice after a crash | Both have the same Message-ID, so mail programs can show them as one |

## Growing

Add workers with `docker compose up -d --scale worker=6`. Reading needs the processor, so about one worker per core makes sense. Files are stored in the database. That is simple to back up, and fine for tens of thousands of invoices. For more, move them to object storage.

# Architecture

![How the parts of Makan connect](architecture.svg)

## Two people say yes in the same second

```mermaid
sequenceDiagram
  participant A as Mona
  participant B as Karim
  participant W1 as Worker 1
  participant W2 as Worker 2
  participant D as PostgreSQL
  A->>W1: yes
  B->>W2: yes
  W1->>D: Lock the opening
  W2->>D: Lock the opening
  Note over W2,D: has to wait
  W1->>D: Book Mona, close the opening, write both messages
  D-->>W1: Saved, all or nothing
  D-->>W2: Lock granted, the opening is filled
  W1-->>A: Done, your appointment is…
  W1-->>B: Someone else answered first
```

If this code had a mistake, the table itself would still refuse a second appointment for the same doctor or the same patient at that time.

## The life of an opening

```mermaid
stateDiagram-v2
  [*] --> open: an appointment is cancelled
  open --> open: next round
  open --> filled: a yes, or the reception books it
  open --> unfilled: nobody left, or too late
  open --> closed: the reception keeps it free
  unfilled --> filled: a late yes, or a phone call
  unfilled --> closed
```

## Decisions

**Timers are rows.** An opening has a `next_action_at`. Workers pick up what is due with `for update skip locked`. Nothing waits in memory, so a restart loses nothing, and more workers can be added without settings.

**A message is saved with the change it reports.** The booking and its "you have it" are written in one transaction, then sent. A patient is never told something that didn't happen.

**The deadline starts when the message leaves.** If WhatsApp is slow, the patient doesn't lose time.

**A late yes still counts** while the slot is free. Refusing it would help nobody.

**One open offer per patient.** Two questions at once are confusing, and a yes to both would block a slot.

**One patient's messages are handled in order**, and different patients don't wait for each other.

## When something fails

| What fails | What happens |
| --- | --- |
| The AI is down or answers nonsense | The patient gets the buttons, and the reception sees the text |
| The AI takes a question for a yes | Nothing is booked, because the words don't show it |
| WhatsApp is down | Three tries, then that person is skipped and the next is asked |
| A number has no WhatsApp | The offer ends at once, and the next person is asked |
| A worker stops in the middle | Its work is free again after two minutes |
| The patient was booked elsewhere meanwhile | The database refuses, the reception is told, and the slot goes on |
| Two transactions block each other | PostgreSQL ends one of them, and it runs again |
| It is night | Offers wait until nine. If it is too late by then, the reception is told |

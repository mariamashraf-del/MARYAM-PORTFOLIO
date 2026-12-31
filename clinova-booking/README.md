# CLINOVA

An appointment booking system for a fictional clinic in Dubai, with a patient side and a clinic desk. Both read the same calendar, so a booking, a cancellation or a move shows up everywhere at once.

> **This is a demo, not a medical system.** It has no accounts, no server and no encryption. Don't enter real patient data. The site says so in the footer, on the booking form and at the desk.

CLINOVA is a concept project by MARYAM.

## Run it

You need Node.js 20.19 or later.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm run build` | Checks types and builds to `dist` |
| `npm run preview` | Serves the build |
| `npm run build:preview` | Builds to `dist-hash` with `#` addresses, for hosts without rewrites |
| `npm run test:e2e` | Runs the Playwright tests on desktop and mobile sizes |

The first test run needs a browser: `npx playwright install chromium`.

## Pages

| Address | Page |
| --- | --- |
| `/` | Home: the next free appointment, and a live board of every doctor's day |
| `/doctors` | Doctors, with search and filters by specialty, language and availability |
| `/doctors/:slug` | Doctor profile |
| `/book/:slug` | Choose a day and time |
| `/book/:slug/details` | Patient form |
| `/appointments`, `/appointments/:id` | My appointments, and the confirmation with calendar file and cancelling |
| `/visit` | Hours, fees and what to bring |
| `/admin` | Clinic desk: the day board, all bookings, search, filters, status, moving and cancelling |

## How it works

- **No double booking.** `src/store/bookings.ts` is the only place that writes bookings. Before every write it reads storage again and refuses a time that is taken, past, outside working hours or more than four weeks ahead. If a time goes while someone is filling in the form, they are told, keep what they typed and get other times.
- **Cancelling frees the time.** A cancelled booking can only be brought back while its old time is still free.
- **Demo bookings are worked out, not stored.** `src/lib/demo.ts` derives invented patients from the doctor, day and time. The clinic always looks busy around today's date, and the same slot always has the same patient. Only your own bookings and desk changes are saved, in Local Storage under `clinova:bookings`.
- **Clinic time.** Every date and time is Dubai time, wherever the visitor is.
- **Rules that make sense.** Children's doctors take patients under 16 and specialists take patients of 16 and over. An appointment can't be marked completed or missed before it starts.
- **Privacy between views.** Patient pages only show bookings made in this browser, never the desk's other patients.

## Structure

React 19, TypeScript, Vite, React Router, CSS Modules and Lucide icons. The font is bundled, so the site makes no outside requests.

```
src/data        doctors, specialties and clinic details
src/lib         time, schedule rules, demo patients, form validation, calendar file
src/store       bookings
src/components  the day board, slot picker, booking dialog and shared parts
src/pages       one file per page
tests           Playwright tests
```

## Before using it for a real clinic

- Move bookings to a server. The database must enforce one booking per doctor, day and time, because a browser check can't protect against two different devices.
- Add staff accounts with permissions, encryption, audit logs and backups, and follow the health data laws that apply.
- Send confirmations and reminders by email or text.
- Replace the doctors, photos, fees and texts, and have a clinician review them.

## Deploy

Any static host works. Rewrites are included for Vercel (`vercel.json`) and Netlify (`public/_redirects`).

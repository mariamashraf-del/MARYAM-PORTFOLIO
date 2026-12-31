# NEXORA

An analytics workspace for a fictional subscription business: revenue, customers, projects and team. Every figure is worked out from one set of records, so adding a customer or changing a price moves the charts, tables, reports and notifications together.

NEXORA is a concept project by MARYAM. All companies, people and figures are invented.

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
| `/` | Overview: monthly revenue against a target, key figures, what changed and what needs attention |
| `/analytics` | Revenue gained and lost, plans, sessions, customers who stayed, regions and sources |
| `/reports` | Four reports to read, print or download as CSV |
| `/customers` | Search, filter, sort, page, add, edit, end a subscription, delete |
| `/projects` | The same for projects, as a list or a timeline |
| `/team` | Each person's weekly workload, with add, edit and hand over |
| `/notifications` | Unread and read notifications, by kind |
| `/settings` | Name, target, prices, notifications, theme and demo data |

## How it works

- **The time ribbon.** Two years of revenue run across the top of Overview, Analytics and Reports. Drag either end, drag the middle, or draw a new period, and the whole page follows. The arrow, Page Up, Page Down, Home and End keys work too.
- **One source for every number.** A customer is a list of dated plan and seat changes. `src/lib/metrics.ts` works out revenue, growth, churn, retention and cohorts from that list. No total is stored or typed in, and the tests check that pages agree with each other.
- **Notifications come from the same data.** `src/lib/alerts.ts` finds new and lost customers, drops in use, late projects and overloaded people.
- **Views are links.** Period, filters, search, sorting and page number are in the address.
- **Charts.** They are drawn in SVG without a chart library. Each has a readout for pointer and keyboard, and the main ones have a table version. Colours were checked for colour blindness in the light and dark themes.
- **Undo.** Adding, editing, deleting and settings changes can be undone for ten seconds.
- **Saving.** Data is kept in Local Storage under `nexora:workspace`. Saved dates move forward with the calendar, so the demo always ends today.

## What is simulated

- Companies, people, subscriptions and projects are generated from a fixed seed in `src/data/seed.ts`.
- Sessions are a formula based on seats, weekday and each customer's habits. They are not measurements.
- A price change applies to past revenue too, so that pricing ideas can be compared.

## Structure

React 19, TypeScript, Vite, React Router, Zustand, CSS Modules and Lucide icons. The font is bundled, so the site makes no outside requests.

```
src/data        types and the demo data
src/lib         metrics, notifications, reports, dates, formats, validation
src/store       the workspace, saved in the browser
src/charts      lines, columns, bars, cohorts and their table versions
src/components  header, time ribbon, data table, dialogs and forms
src/pages       one file per page
tests           Playwright tests
```

## Before using it for a real business

There are no accounts, permissions or server. A real product needs an API, sign-in with roles, billing data from the payment provider, and the figures worked out on the server once there are more than a few thousand customers.

## Deploy

Any static host works. Rewrites are included for Vercel (`vercel.json`) and Netlify (`public/_redirects`).

# HAVEN

A property platform for a fictional estate agency in Cape Town. Visitors describe the home they want in one sentence, browse a list next to a map, compare what they saved and ask for a viewing. The office side manages the homes and enquiries.

HAVEN is a concept project by MARYAM. The agency, homes, prices and agents are invented.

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
| `/` | Home: the search sentence, new homes, the four areas and the agents |
| `/homes` | Listings with search, filters, sorting and a map |
| `/homes/:id` | Photos, facts, map, monthly cost and the viewing form |
| `/agents`, `/agents/:id` | Agents, filtered by area, and their profiles |
| `/saved` | Saved homes, with a side-by-side comparison |
| `/contact` | Buying, selling and other questions |
| `/office` | Homes and enquiries: search, status, delete |
| `/office/new`, `/office/:id` | Add or edit a home |

## How it works

- **Filters.** Price from and to, type, area, bedrooms, floor area, ten features and sold homes. They are all in the address, so a search can be shared or bookmarked.
- **The map.** It is drawn in SVG from public coastline data, without a map service or key. Prices show where there is room, and crowded homes become dots until you zoom in. The coast is simplified and there are no streets.
- **Viewings.** Requests need a day from tomorrow to two months ahead, never a Sunday. They arrive in the office under Enquiries.
- **Monthly cost.** A standard repayment formula with deposit, interest and years. It leaves out transfer duty, legal fees, rates and levies.
- **The office.** Homes can be added, edited, marked under offer or sold, and deleted. Click the map to place one. Photos come from the library or are uploaded and made smaller in the browser.
- **Saving.** Everything is kept in Local Storage under `haven:site`. Browsers allow about 5 MB, which is room for roughly 15 to 30 uploaded photos. If it is full, the office says so and keeps the earlier version.

## Structure

React 19, TypeScript, Vite, React Router, Zustand, CSS Modules and Lucide icons. The font is bundled, so the site makes no outside requests.

```
src/data        homes, agents and types
src/lib         filters, coastline, dates, formats, validation, photo resizing
src/store       saved homes, enquiries and office changes
src/components  map, gallery, cards and forms
src/pages       one file per page
tests           Playwright tests
```

## Before using it for a real agency

- **There is no login or server.** Anyone can open the office, and messages stay in the visitor's browser. A real site needs accounts, a database, photo storage and email.
- Follow the privacy law that applies to names, phone numbers and emails.
- Replace the homes, photos, agents and texts. If buyers need streets, add a map service and check its price first.

## Deploy

Any static host works. Rewrites are included for Vercel (`vercel.json`) and Netlify (`public/_redirects`).

# LUNE: fashion brand website

A brand site for a fictional Lisbon fashion house, designed and built by MARYAM as a concept project.
LUNE makes four collections a year, named after the phases of the moon and ordered from black to white. That idea drives
the hero, the navigation, the colours and the product range.

## Run it

Needs Node.js 20.19 or newer.

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run build:preview` | Build to `dist-hash/`, which works in any folder without server rewrites |
| `npm run test:e2e` | Browser tests on desktop and mobile. The first time, run `npx playwright install chromium` |

## Pages

| Route | Content |
|---|---|
| `/` | Phase hero, brand statement, featured pieces, product showcase, editorial, appointments |
| `/collections`, `/collections/:slug` | The four collections, and one page for each |
| `/pieces` | All 19 pieces, filtered by type and collection. Filters are kept in the URL |
| `/pieces/:slug` | Photos, size choice, cloth, cut and care, and an enquiry button that prefills the form |
| `/story`, `/editorial`, `/contact` | Brand story, five-picture editorial linked to the pieces, validated contact form |

## Stack

React, TypeScript, Vite, React Router and CSS Modules. Fonts (Tenor Sans, Hanken Grotesk) are bundled through Fontsource,
so the site makes no requests to outside services.

```
src/
  components/   Header, Footer, Picture, PieceCard, Phase
  data/         Collections, pieces and photo sizes. Edit these to change content
  lib/          Form validation and storage, formatting, page titles
  pages/        One component and one CSS module per route
  styles/       Design tokens and base styles
tests/          Playwright tests
```

## Before using it for a real client

- The contact form saves to Local Storage and sends nothing. Replace `saveEnquiry` in `src/lib/enquiry.ts` with an API call.
- The address, phone number, founder and prices are invented.
- Photos are stock images (see `CREDITS.md`). A real brand needs its own photography.
- This is a brand site, so it has no cart or checkout.

## Deploy

Any static host works. Rewrites for page routes are included for Vercel (`vercel.json`) and Netlify (`public/_redirects`).

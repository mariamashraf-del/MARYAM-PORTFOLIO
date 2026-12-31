# VELORA

An online shop for a fictional skincare brand. Everything in the shop is connected: the bag, wishlist, stock, totals, checkout and order all read from the same store.

VELORA is a concept project by MARYAM. **It takes no payments.** The checkout says so, never asks for card details, and nothing is shipped.

> **In progress.** Some product, texture and campaign pictures are temporary stand-ins until the final renders are finished.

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
| `/` | Home, with the routine finder |
| `/shop` | All products, with search, filters and sorting |
| `/categories`, `/categories/:slug` | The five categories, and each one |
| `/product/:slug` | Product details |
| `/wishlist` | Saved products |
| `/cart` | Shopping bag, discount code and summary |
| `/checkout` | Contact, address, delivery method and order summary |
| `/order/:id` | Order confirmation |
| `/help` | Delivery and returns |

There is also a quick bag that slides in from any page, and a page for unknown addresses.

## How it works

- **One store.** `src/store/shop.ts` holds the bag, wishlist, discount code and orders. It is saved in Local Storage under `velora:shop`, and other open tabs follow changes.
- **One calculator.** `src/lib/pricing.ts` is the only place that adds up money, in whole cents. Delivery is $6, free from $75 after discounts, or $14 for express. The demo code is `VELORA10`.
- **Stock is respected.** You can't add more than is in stock, from any page. Placing a demo order does not lower the stock.
- **Saved data is checked.** Unknown products and impossible amounts are dropped when the shop loads.
- **Filters live in the URL**, so a filtered page can be shared or reloaded.
- **Orders keep their own prices**, so a later price change doesn't rewrite an old order. The last ten are kept, in this browser only, with the address typed in.

## Structure

React 19, TypeScript, Vite, React Router, Zustand, CSS Modules and Lucide icons. Fonts are bundled, so the site makes no outside requests.

```
src/data        products, categories and routines
src/store       the shop store
src/lib         pricing, catalogue search, checkout validation
src/components  shared parts
src/pages       one file per page
studio          the Blender scripts behind the product pictures
tests           Playwright tests
```

## Product pictures

The packaging was designed for this project and rendered in 3D, so no real brand appears. You only need this to change a pack or add a product. It needs Python 3.13 and `npm install` first.

```bash
python3.13 -m venv studio/.venv && studio/.venv/bin/pip install -r studio/requirements.txt
```

```bash
studio/.venv/bin/python studio/render.py cloud-day-cream && studio/.venv/bin/python studio/export.py
```

## Before using it for a real client

- Connect a real payment provider, and create orders and check prices and stock on a server.
- Replace the products, ingredients, claims and prices. The ones here are invented and have not had any cosmetic or regulatory review.
- Send real confirmation emails, and add privacy and terms pages.

## Deploy

Any static host works. Rewrites are included for Vercel (`vercel.json`) and Netlify (`public/_redirects`).

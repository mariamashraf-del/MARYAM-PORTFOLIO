# NOIR: restaurant website

A website for a fictional grill in a 1947 cinema in Downtown Cairo, designed and built by MARYAM as a concept project.
The look comes from film noir: dark photography, high-contrast Bodoni type, and photos that open like light through a blind.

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
| `/` | Hero with quick table search, signature dishes, story, photo strip, opening hours |
| `/menu` | 23 dishes and drinks. Filter by course, vegetarian, vegan, gluten and nuts, or search ingredients. Each dish opens with price, ingredients, allergens and a drink pairing |
| `/reserve` | Guests, day, time and details, then a confirmation you can change or cancel |
| `/gallery` | Photos by scene, with a full-screen viewer that takes arrow keys |
| `/about`, `/visit` | The building and kitchen. Address, sketch map, directions, group enquiries |

Menu filters and the open dish are kept in the URL, so any view can be shared. On phones, menu, call and reserve stay in a bar at the bottom.

## How reservations work

- Closed days, opening hours, one hour's notice, a 60-day limit and a maximum of 8 guests are all enforced in `src/lib/booking.ts`.
- Each sitting has 24 seats. The number already taken is made up, but stable, so some sittings show as full.
- The booking is saved in Local Storage. The header and the reservation page both read it.

## Stack

React, TypeScript, Vite, React Router and CSS Modules. Fonts (Bodoni Moda, Schibsted Grotesk) are bundled through Fontsource,
so the site makes no requests to outside services.

```
src/
  components/   Header, Footer, MobileBar, DishList, DishDialog, StreetMap, Picture
  data/         Menu, gallery, restaurant details. Edit these to change content
  lib/          Reservation rules and storage, page titles
  pages/        One component and one CSS module per route
tests/          Playwright tests
```

## Before using it for a real client

- Reservations and messages reach no one. Replace `getSlots` and `saveBooking` with calls to a real reservations service, and connect the form in `src/pages/Visit.tsx`.
- The restaurant, people, address, phone number and prices are invented, and the map is a sketch.
- Allergen data is sample content. A real kitchen must supply and check its own.
- Photos are stock images (see `CREDITS.md`).

## Deploy

Any static host works. Rewrites for page routes are included for Vercel (`vercel.json`) and Netlify (`public/_redirects`).

# MARYAM: portfolio of Mariam Rady

The personal site that brings the eleven projects of this repository together, in English and Arabic. English is the default. Web development and AI automation get the same space everywhere.

**Not published yet.** Nothing goes online until the workflow below is started by hand.

## Change your details

Everything personal is in [src/site.mjs](src/site.mjs):

| What | How |
| --- | --- |
| Email, WhatsApp, LinkedIn, GitHub | `contact`. What is empty is hidden. The phone number is used for the WhatsApp button and never shown as text |
| Portrait | Not set. The About section is laid out without one. To add it, put the picture in `public/images` (4:5, at least 1000 pixels wide) and write its file name in `portrait` |
| Links to the code | Write the address of the repository in `repository` |
| The four featured projects | Change `featured` |

Texts are in [src/text.mjs](src/text.mjs) and [src/projects.mjs](src/projects.mjs), always as `[English, Arabic]`.

## See it on your computer

Needs Node.js 20.19 or newer, and nothing to install for the site itself. The live demos come from the six website folders, so build them once. In each of them, run:

```bash
npm ci && npm run build:preview
```

Then, in this folder:

```bash
npm run build
```

```bash
npm run preview
```

Open http://localhost:4173. This preview is hidden from search engines. `npm test` checks links, pictures and both languages.

## Publish it for free

1. In the repository: Settings, Pages, Source: GitHub Actions.
2. Actions, "Publish portfolio", "Run workflow".

It builds the demos and the site, checks them and puts them online. It stops if no contact is filled in. The workflow has to be on the `main` branch first.

## The identity

- **Two م make an M.** The name begins and ends with the same letter in both languages. Two Arabic meems facing each other form the mark.
- **One pen.** MARYAM and مريم are drawn in [src/lettering.mjs](src/lettering.mjs) with one constant line. On the first page, its outer legs run on and hold the two fields of work.
- **Colours from sage**, which is called maryamiyya in Arabic: leaf `#c5d1b4`, stem `#351431`, flower `#c8281b`, and paper `#f8faf3`.
- **Type.** Kufam for titles in both scripts, Familjen Grotesk and Alexandria for reading. All under the SIL Open Font License, and served from the site itself.

## How it is made

`build.mjs` writes plain HTML with relative links, so it works in any folder and on any host. There is no framework, no JavaScript in the visitor's browser, no cookies and no request to another server. Motion is CSS only and off for people who prefer less of it.

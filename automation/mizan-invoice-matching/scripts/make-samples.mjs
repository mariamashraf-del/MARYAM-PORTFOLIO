// Makes samples/*.pdf from samples/data.json. Only needed after changing them. Needs Playwright:
//   npx playwright@1 install chromium && node scripts/make-samples.mjs
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { LAYOUTS, prepare, toPdf } from './layouts.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const folder = new URL('../samples/', import.meta.url)
const data = JSON.parse(readFileSync(new URL('data.json', folder), 'utf8'))
const browser = await chromium.launch()
for (const doc of data.documents) await toPdf(browser, LAYOUTS[doc.layout](prepare(data, doc)), new URL(`${doc.file}.pdf`, folder).pathname, doc.layout === 'scan')
await browser.close()
console.log(`Made ${data.documents.length} documents.`)

// Makes the invoices for the measurement, with random content from a fixed seed. Needs Playwright, like make-samples.mjs.
//   node eval/make.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { LAYOUTS, prepare, toPdf } from '../scripts/layouts.mjs'
import { FRESH, LAST } from './fresh.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const data = JSON.parse(readFileSync(new URL('../samples/data.json', import.meta.url), 'utf8'))
let seed = 20261
const random = (n) => (seed = (seed * 48271) % 2147483647) % n
const skus = Object.keys(data.items), suppliers = Object.keys(data.suppliers)
const numbers = [() => `INV-${1000 + random(9000)}`, () => `${2026}/${100 + random(900)}`, () => String(10000 + random(90000)), () => `A${random(9)}-${100 + random(900)}`]
const files = []
const browser = await chromium.launch()
mkdirSync(new URL('invoices', import.meta.url), { recursive: true })
for (const [set, layouts, each] of [['known', { ...LAYOUTS, statement: null, scan: null, chatty: null, boxes: null }, 6], ['new', { boxes: LAYOUTS.boxes, ...FRESH }, 4], ['last', LAST, 4]])
  for (const [name, draw] of Object.entries(layouts).filter(([, d]) => d))
    for (let i = 0; i < each; i++) {
      const pool = [...skus], lines = Array.from({ length: 1 + random(6) }, () => [pool.splice(random(pool.length), 1)[0], 1 + random([12, 60, 900][random(3)]), ((5 + random([400, 20000, 90000][random(3)])) / 100).toFixed(2)])
      // In the layout with Arabic figures, numbers have no letters.
      const doc = { supplier: suppliers[random(6)], po: `PO-${1100 + random(800)}`, number: name === 'digits' ? numbers[random(4)]().replace(/[A-Z-]/g, '') : numbers[random(4)](), date: `2026-${String(1 + random(12)).padStart(2, '0')}-${String(1 + random(28)).padStart(2, '0')}`, lines }
      const x = prepare(data, doc), file = `${set}-${name}-${i + 1}.pdf`, scanned = i % 3 === 2
      await toPdf(browser, draw(x), new URL(`invoices/${file}`, import.meta.url).pathname, scanned, random(2) ? 0.6 : -0.4)
      const d = (c) => (c / 100).toFixed(2)
      files.push({ file, set, layout: name, scanned, number: doc.number, date: doc.date, order: doc.po, tax_no: x.s.tax_no, iban: x.iban, net: d(x.net), tax: d(x.vat), total: d(x.total), lines: x.lines.map((l) => [String(l.quantity), d(l.price), d(l.amount)]) })
    }
await browser.close()
writeFileSync(new URL('truth.json', import.meta.url), JSON.stringify(files, null, 1))
console.log(`Made ${files.length} invoices.`)

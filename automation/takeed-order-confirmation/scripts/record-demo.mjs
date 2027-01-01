// Records the demo video from the running system. Needs Playwright and ffmpeg, which are not part of this project:
//   npx playwright@1 install chromium
//   node scripts/record-demo.mjs docs/demo.mp4
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { chromium } = createRequire(import.meta.url)('playwright')
const password = /^OFFICE_PASSWORD=(.*)$/m.exec(readFileSync(new URL('../.env', import.meta.url), 'utf8'))[1]
const dir = mkdtempSync(join(tmpdir(), 'takeed-'))
const size = { width: 1440, height: 900 }
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: size, recordVideo: { dir, size } })
// A caption bar on every page, and a dot that follows the pointer.
await context.addInitScript(() => addEventListener('DOMContentLoaded', () => {
  const bar = document.createElement('div')
  bar.id = 'caption'
  Object.assign(bar.style, { position: 'fixed', zIndex: 99, left: 0, right: 0, bottom: 0, padding: '18px 32px 22px', background: '#15181e', color: '#fff', font: '500 24px Plex, system-ui', textAlign: 'center', minHeight: '76px', pointerEvents: 'none' })
  const dot = document.createElement('div')
  Object.assign(dot.style, { position: 'fixed', zIndex: 100, width: '22px', height: '22px', margin: '-11px 0 0 -11px', borderRadius: '50%', background: '#c2183a99', pointerEvents: 'none', left: '-50px' })
  document.body.append(bar, dot)
  document.body.style.paddingBottom = '76px'
  bar.textContent = sessionStorage.caption ?? ''
  addEventListener('mousemove', (e) => { dot.style.left = `${e.clientX}px`; dot.style.top = `${e.clientY}px` })
}))
const page = await context.newPage()
const wait = (s) => page.waitForTimeout(s * 1000)
const say = async (text, s = 3.5) => { await page.evaluate((t) => { sessionStorage.caption = t; document.getElementById('caption').textContent = t }, text); await wait(s) }
const click = async (target) => { await target.waitFor(); const b = await target.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 18 }); await wait(0.3); await target.click() }
const button = (name) => page.getByRole('button', { name })
const SANDBOX = 'http://localhost:8091'
const OFFICE = 'http://localhost:8090'

await page.goto(SANDBOX)
await say('Takeed confirms cash-on-delivery orders on WhatsApp before they ship.', 4)
await say('This is a demo. The shop, WhatsApp, the courier and the customers are simulated.', 4)
await say('An order arrives, but the address has no building number.', 2)
await click(button(/^Address without/))
await page.getByText('نأكد الطلب؟').waitFor()
await say('The customer gets a message within seconds.', 3.5)
await click(button('تأكيد الطلب'))
await page.getByText('رقم العمارة أو علامة').waitFor()
await say('They confirm. Takeed asks for what the courier still needs.', 4)
await page.getByRole('textbox', { name: 'Message' }).pressSequentially('عمارة ٢٢ الدور الخامس جنب الصيدلية', { delay: 60 })
await click(button('Send').first())
await page.getByText(/on the way/).first().waitFor()
await say('The reply is understood, the order is confirmed and the courier is booked.', 5)
await say('Now a customer who refused two deliveries before.', 2)
await click(button(/^Refused twice/))
await page.locator('#chat').getByText(/كريم/).last().waitFor()
await click(button('تأكيد الطلب'))
await page.getByText('حد من فريقنا').waitFor()
await say('Even after a yes, this order waits for a person.', 3.5)

await page.evaluate(() => { sessionStorage.caption = 'In the office, a person signs in.' })
await page.goto(OFFICE)
await page.getByLabel('Your name').fill('Maryam')
await page.getByLabel('Office password').fill(password)
await button('Sign in').click()
await page.locator('#list button').first().waitFor()
await say('The office only sees the orders that need someone.', 2.5)
await click(page.locator('#list button').filter({ hasText: 'كريم' }).first())
await page.getByRole('heading', { name: 'Risk', exact: true }).waitFor()
await say('It shows why: the risk, point by point, the conversation and every step.', 5.5)
await click(button('Approve and ship'))
await page.locator('.stamp[data-s=shipped]').waitFor()
await say('One click, and it ships.', 3)

await page.goto(SANDBOX)
await say('What if the courier’s system goes down?', 2)
await page.locator('[data-fault=courier]').selectOption('down')
await wait(1)
await click(button(/^Regular customer/))
await page.getByText('بيتجهز للشحن').last().waitFor()
await say('A regular customer is not even asked. But the courier doesn’t answer.', 5)
await page.evaluate(() => { sessionStorage.caption = 'In the office, the order is marked as confirmed but not shipped.' })
await page.goto(OFFICE)
await click(button(/^On the way/))
await click(page.locator('#list button').filter({ hasText: 'confirmed' }).first())
await page.getByText(/Courier not reachable/).first().waitFor()
await say('The order is not lost. Takeed tries again by itself.', 3)
await context.request.post(`${SANDBOX}/api/faults`, { data: {} })
await page.locator('.stamp[data-s=shipped]').waitFor({ timeout: 90_000 })
await say('The courier is back, and the parcel is booked. Nobody had to do anything.', 5)
await say('Built with n8n, PostgreSQL, TypeScript and a replaceable AI model.', 4)
const video = page.video()
await context.close()
await browser.close()
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '0.6', '-i', await video.path(), '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', process.argv[2] ?? 'demo.mp4'])
console.log('Recorded.')

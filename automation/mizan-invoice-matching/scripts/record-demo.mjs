// Records the demo video from a freshly started demo: a supplier on one side, the accounts team on the other.
// Needs Playwright and ffmpeg, which are not part of this project:
//   npx playwright@1 install chromium
//   docker compose down -v && docker compose up -d
//   node scripts/record-demo.mjs docs/demo.mp4
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { chromium } = createRequire(import.meta.url)('playwright')
const password = readFileSync(new URL('../.env', import.meta.url), 'utf8').match(/^DESK_PASSWORD=(.*)$/m)[1]
const dir = mkdtempSync(join(tmpdir(), 'mizan-'))
const browser = await chromium.launch()
const opened = []
const dot = () => addEventListener('DOMContentLoaded', () => {
  const d = document.createElement('div')
  Object.assign(d.style, { position: 'fixed', zIndex: 100, width: '22px', height: '22px', margin: '-11px 0 0 -11px', borderRadius: '50%', background: '#1e3fb888', pointerEvents: 'none', left: '-50px' })
  document.body.append(d)
  addEventListener('mousemove', (e) => { d.style.left = `${e.clientX}px`; d.style.top = `${e.clientY}px` })
})
async function open(width, height, cookies, script) {
  const context = await browser.newContext({ viewport: { width, height }, recordVideo: { dir, size: { width, height } } })
  if (cookies) await context.addCookies(cookies)
  if (script) await context.addInitScript(script)
  const page = await context.newPage()
  opened.push({ page, context, at: Date.now() })
  return page
}
// Signing in happens before the recording, so no password is ever in the picture.
const first = await browser.newContext(), door = await first.newPage()
await door.goto('http://localhost:8500')
await door.fill('#login', 'tarek')
await door.fill('#password', password)
await door.click('#door .main')
await door.locator('#list .top').waitFor()
const cookies = await first.cookies()
await first.close()

const supplier = await open(520, 860, null, dot), desk = await open(1400, 860, cookies, dot), caption = await open(1920, 120)
await Promise.all([supplier.goto('http://localhost:8501'), desk.goto('http://localhost:8500'), caption.goto('http://localhost:8501/sim.css')])
await caption.setContent('<body style="margin:0;background:#16181d;color:#fff;font-family:system-ui;display:grid;place-content:center;text-align:center;height:120px"><p dir="rtl" style="margin:0;font-size:28px;font-weight:600"></p><p style="margin:0;font-size:20px;color:#d7dae1"></p>')
await supplier.locator('#docs li').first().waitFor()
await supplier.evaluate(() => document.querySelector('main').scrollIntoView())
const wait = (s) => desk.waitForTimeout(s * 1000)
const say = async (ar, en, s = 4) => { await caption.evaluate(([a, b]) => { const p = document.querySelectorAll('p'); p[0].textContent = a; p[1].textContent = b }, [ar, en]); await wait(s) }
const click = async (page, target) => { await target.scrollIntoViewIfNeeded(); const b = await target.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 20 }); await wait(0.3); await target.click() }
const send = (n) => click(supplier, supplier.locator('#docs button').nth(n))
const item = (text) => desk.locator('.item', { hasText: text }).first()
const home = () => click(desk, desk.locator('.home'))

const from = Date.now()
await say('«ميزان» بيراجع كل فاتورة قبل ما تتدفع، ومابيوقفش غير المختلف', 'Mizan checks every invoice before it is paid, and stops only what doesn’t fit', 4.5)
await send(0)
await send(1)
await say('ناحية المورد بيبعت إيميل. دي فاتورتين مظبوطين، بالإنجليزي وبالعربي', 'A supplier sends an email. These two invoices are fine, one in English and one in Arabic', 2)
await item('DR-2231').waitFor()
await item('5518').waitFor()
await say('اتقروا واتقارنوا بأمر الشراء وباللي وصل، واتوافق عليهم لوحدهم', 'Read, compared with the order and the delivery, and approved without a person', 4.5)
await send(2)
await item('0871').waitFor()
await click(desk, item('0871'))
await desk.locator('.page img').waitFor()
await say('هنا السعر أعلى من المتفق عليه. الأحمر بيوري مكانه على الورقة', 'Here the price is higher than agreed. Red shows the place on the paper', 5.5)
await desk.locator('tbody .value').nth(2).hover()
await say('كل رقم مربوط بمكانه، والحساب كله بالكود مش بالذكاء الاصطناعي', 'Every number keeps its place, and all sums are done by code, not by AI', 5)
await click(desk, desk.getByText('اطلب تصحيح من المورد'))
await desk.locator('dialog[open]').waitFor()
await say('الرسالة للمورد جاهزة، وحد من الفريق بيراجعها ويبعتها', 'The letter to the supplier is ready. A person reads it and sends it', 5.5)
await click(desk, desk.locator('dialog .main'))
await wait(1.5)
await home()
await send(3)
await desk.locator('.item', { hasText: 'ميزان وافق' }).nth(2).waitFor()
await say('وصل التصحيح، فالفاتورة عدّت', 'The correction has arrived, and passes', 4)
await send(7)
await item('0902').waitFor()
await click(desk, item('0902'))
await desk.locator('.page img').waitFor()
await say('الحساب البنكي اتغير، والإيميل مش المسجل. دي طريقة احتيال معروفة', 'The bank account has changed, and the sender isn’t the usual one. A known kind of fraud', 5)
await say('الموافقة للمدير بس، وبعد مكالمة. والدفع دايمًا للحساب المسجل عندنا', 'Only the manager can approve, after a call. The list always has the account from our records', 5.5)
await home()
await send(8)
await send(6)
await item('TS-0419').waitFor()
await item('متكررة').waitFor()
await say('ورقة متصورة اتقرت صح، والفاتورة اللي اتبعتت مرتين وقفت', 'A scanned page is read too, and an invoice that was sent twice is stopped', 5)
await click(desk, desk.locator('#week'))
await desk.locator('dialog[open] table').waitFor()
await say('وكل أسبوع تقرير على Google Sheets وبالإيميل', 'And every week a report, in Google Sheets and by email', 5)
await say('الموردين ونظام المشتريات والجدول هنا محاكاة. Python و PostgreSQL و OCR', 'Suppliers, ordering system and sheet are simulated here. Python, PostgreSQL and OCR', 4.5)
const end = Date.now()
const inputs = []
for (const { page, context, at } of opened) { const v = page.video(); await context.close(); inputs.push('-ss', String((from - at) / 1000), '-i', await v.path()) }
await browser.close()
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', '[0][1]hstack[t];[t][2]vstack', '-t', String((end - from) / 1000), '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', process.argv[2] ?? 'demo.mp4'])
console.log('Recorded.')

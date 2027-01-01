// Records the demo video from a freshly started demo: the customer's page and the team's desk side by side.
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
const dir = mkdtempSync(join(tmpdir(), 'sanad-'))
const browser = await chromium.launch()
const opened = []
const dot = () => addEventListener('DOMContentLoaded', () => {
  const d = document.createElement('div')
  Object.assign(d.style, { position: 'fixed', zIndex: 100, width: '22px', height: '22px', margin: '-11px 0 0 -11px', borderRadius: '50%', background: '#1d4a68aa', pointerEvents: 'none', left: '-50px' })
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
// Signing in happens before the recording, so no password or code is ever in the picture.
async function signedIn(path, steps) {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto(`http://localhost:8300${path}`)
  await steps(page)
  const cookies = await context.cookies()
  await context.close()
  return cookies
}
await fetch('http://localhost:8301/control', { method: 'POST', body: '{"reset": true}' })
const customer = await signedIn('/', async (p) => {
  await p.fill('#phone', '01000000102')
  await p.click('#ask button')
  await p.locator('#code').waitFor()
  await p.waitForTimeout(500)
  const { sms } = await (await fetch('http://localhost:8301/state')).json()
  await p.fill('#code', sms.at(-1).text.match(/\d{6}/)[0])
  await p.click('#use .main')
  await p.locator('#home').waitFor()
})
const lead = await signedIn('/desk', async (p) => {
  await p.fill('#login', 'salma')
  await p.fill('#password', password)
  await p.click('#enter .main')
  await p.locator('#room').waitFor()
})
const shop = await open(860, 860, customer, dot), desk = await open(1090, 860, lead, dot), caption = await open(1950, 120)
await Promise.all([shop.goto('http://localhost:8300'), desk.goto('http://localhost:8300/desk'), caption.goto('http://localhost:8301/sim.css')])
await caption.setContent('<body style="margin:0;background:#2a1c18;color:#fff;font-family:system-ui;display:grid;place-content:center;text-align:center;height:120px"><p dir="rtl" style="margin:0;font-size:28px;font-weight:600"></p><p style="margin:0;font-size:20px;color:#e9ddd7"></p>')
const wait = (s) => shop.waitForTimeout(s * 1000)
const say = async (ar, en, s = 4) => { await caption.evaluate(([a, b]) => { const p = document.querySelectorAll('p'); p[0].textContent = a; p[1].textContent = b }, [ar, en]); await wait(s) }
const click = async (page, target) => { await target.scrollIntoViewIfNeeded(); const b = await target.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 20 }); await wait(0.3); await target.click() }
const write = async (text) => { const box = shop.locator('#text'); await box.click(); await box.pressSequentially(text, { delay: 38 }); await click(shop, shop.locator('#write .main')); await wait(1.5) }

const from = Date.now()
await say('«سند» بيحل مشكلة العميل، بحدود محدش يقدر يتخطاها', 'Sanad solves the customer’s problem, within limits nobody can talk it out of', 4.5)
await say('الناحية دي العميل، والتانية مكتب الفريق. المتجر والذكاء الاصطناعي هنا محاكاة', 'One side is the customer, the other the team’s desk. The shop and the AI are simulated here', 4.5)
await write('لو رجعتوا الفلوس على الكارت بتاخد قد إيه؟')
await click(shop, shop.locator('#talk summary').first())
await say('الرد من صفحات المتجر، والعميل يقدر يفتح المصدر', 'The answer comes from the shop’s pages, and the customer can open the source', 5)
await write('النجفة وصلت مكسورة وعايز فلوسي')
await shop.locator('.decide').waitFor()
await say('لقى الطلب وحسب المبلغ. ومفيش حاجة بتتنفذ قبل ما العميل يضغط', 'It found the order and the amount. Nothing happens before the customer presses', 5)
await click(shop, shop.locator('.decide'))
await desk.locator('.ask').waitFor()
await say('المبلغ كبير، فالقواعد بتطلب موافقة قائد الفريق', 'The amount is large, so the rules ask for the team lead', 4)
await click(desk, desk.locator('.ask .link'))
await say('قدامه السبب، والمحادثة، وكل خطوة عملها سند', 'They see the reason, the chat, and every step Sanad took', 5.5)
await click(desk, desk.locator('.ask .decide'))
await shop.getByText('RF-').waitFor()
await say('ضغطة واحدة، وسند كمّل الباقي وبلّغ العميل', 'One press, and Sanad finishes the job and tells the customer', 5)
await write('الغي الطلب 4033')
await say('الطلب اتشحن، فالقواعد رفضت. الذكاء الاصطناعي بيطلب بس، مابيقررش', 'That order has shipped, so the rules say no. The AI can only ask, not decide', 5.5)
await write('فيه ريحة حريق من الأباجورة')
await shop.locator('#with', { hasText: 'زميل' }).waitFor()
await say('ولما يكون فيه خطر، بيروح لموظف على طول', 'And when there is danger, a person gets the chat at once', 4)
const reply = desk.locator('#chat textarea')
await reply.click()
await reply.pressSequentially('أهلًا كريم، أنا سلمى. التيار مفصول دلوقتي؟', { delay: 38 })
await click(desk, desk.locator('#chat form .main'))
await wait(4)
await say('Python و FastAPI و PostgreSQL ووكيل ذكاء اصطناعي بأدوات', 'Python, FastAPI, PostgreSQL and an AI agent with tools', 4)
const end = Date.now()
const inputs = []
for (const { page, context, at } of opened) { const v = page.video(); await context.close(); inputs.push('-ss', String((from - at) / 1000), '-i', await v.path()) }
await browser.close()
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', '[0][1]hstack[t];[t][2]vstack', '-t', String((end - from) / 1000), '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', process.argv[2] ?? 'demo.mp4'])
console.log('Recorded.')

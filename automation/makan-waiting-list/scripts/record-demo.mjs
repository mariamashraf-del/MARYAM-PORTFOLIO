// Records the demo video from a freshly started demo: the reception desk and the patients' phones side by side.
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
const password = /^OFFICE_PASSWORD=(.*)$/m.exec(readFileSync(new URL('../.env', import.meta.url), 'utf8'))[1]
const dir = mkdtempSync(join(tmpdir(), 'makan-'))
const browser = await chromium.launch()
const opened = []
async function open(width, height, script) {
  const context = await browser.newContext({ viewport: { width, height }, recordVideo: { dir, size: { width, height } } })
  if (script) await context.addInitScript(script)
  const page = await context.newPage()
  opened.push({ page, context, at: Date.now() })
  return page
}
const dot = () => addEventListener('DOMContentLoaded', () => {
  const d = document.createElement('div')
  Object.assign(d.style, { position: 'fixed', zIndex: 100, width: '22px', height: '22px', margin: '-11px 0 0 -11px', borderRadius: '50%', background: '#ff5a36aa', pointerEvents: 'none', left: '-50px' })
  document.body.append(d)
  addEventListener('mousemove', (e) => { d.style.left = `${e.clientX}px`; d.style.top = `${e.clientY}px` })
})
const office = await open(1240, 860, dot), phones = await open(680, 860, dot), caption = await open(1920, 120)
await Promise.all([office.goto('http://localhost:8100'), phones.goto('http://localhost:8101'), caption.goto('http://localhost:8101/icon.svg')])
await caption.goto('http://localhost:8101/base.css')
await caption.setContent('<link rel="stylesheet" href="http://localhost:8101/base.css"><body style="background:#1f1b2d;color:#fff;display:grid;place-content:center;text-align:center;height:120px"><p dir="rtl" style="font-size:28px;font-weight:600"></p><p style="font-size:20px;color:#d8d3e6"></p>')
const wait = (s) => office.waitForTimeout(s * 1000)
const say = async (ar, en, s = 4) => { await caption.evaluate(([a, b]) => { const p = document.querySelectorAll('p'); p[0].textContent = a; p[1].textContent = b }, [ar, en]); await wait(s) }
const click = async (page, target) => { await target.scrollIntoViewIfNeeded(); const b = await target.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 20 }); await wait(0.3); await target.click() }
const phone = (name) => phones.locator('.phone').filter({ hasText: name })
const write = async (name, text) => { const p = phone(name); await p.scrollIntoViewIfNeeded(); await p.locator('input').pressSequentially(text, { delay: 55 }); await click(phones, p.getByRole('button', { name: 'Send' })) }

await office.locator('input[name=name]').fill('مريم')
await office.locator('input[name=password]').fill(password)
await office.locator('#login .main').click()
await office.locator('.slot').first().waitFor()
const from = Date.now()
await say('«مكان» بيملا المعاد الملغي من قايمة الانتظار', 'Makan fills a cancelled appointment from the waiting list', 4)
await say('العيادة والمرضى وواتساب هنا محاكاة، والدقيقة بتعدي في ثانيتين', 'The clinic, the patients and WhatsApp are simulated. A minute lasts two seconds', 4)
await say('مريضة اعتذرت عن معاد بكرة', 'A patient can’t come tomorrow', 1)
await click(office, office.getByRole('button', { name: /سلمى وهبة/ }))
await click(office, office.getByRole('button', { name: 'إلغاء المعاد' }))
await click(office, office.locator('dialog .main'))
await office.locator('.round li.sent').nth(2).waitFor()
await say('اتعرض فورًا على 3: المستعجل الأول، وبعده الأقدم', 'Three people are asked at once: urgent first, then the longest wait', 5)
await write('سناء فهمي', 'لا للأسف مش هينفع')
await office.locator('li.declined').waitFor()
await say('واحدة اعتذرت، ومكانها في القايمة محفوظ', 'One says no and keeps her place on the list', 3.5)
await say('والاتنين الباقيين هيضغطوا «احجزلي» في نفس اللحظة', 'The other two tap yes in the same instant', 1.5)
await click(phones, phones.locator('#everyone'))
await office.locator('li.accepted').waitFor()
await say('واحد بس بيحجز، والتاني بيعرف فورًا. مفيش حجز مزدوج', 'Exactly one gets it, and the other is told. No double booking', 6)
await say('مريض تاني بيكتب إنه عايز يلغي معاده', 'Another patient writes to cancel', 0.5)
await write('طارق فوزي', 'معلش عايز الغي معادي')
await phone('طارق فوزي').getByRole('button', { name: 'إلغاء المعاد' }).waitFor()
await say('مفيش إلغاء قبل ما يأكد بالزرار', 'Nothing is cancelled before they confirm with a button', 3)
await click(phones, phone('طارق فوزي').getByRole('button', { name: 'إلغاء المعاد' }))
await office.locator('.slot.free').waitFor()
await click(office, office.locator('.slot.free'))
await say('والمعاد بيتعرض على غيره من غير أي تدخل', 'The slot goes to the list without anyone’s help', 5)
await say('رسالة طبية؟ النظام مابيديش نصيحة', 'A medical message? Makan gives no advice', 0.5)
await write('كريم الشاذلي', 'عندي ألم في الصدر')
await phone('كريم الشاذلي').getByText('123').waitFor()
await office.locator('.alert.medical').waitFor()
await say('بيبعت رقم الإسعاف فورًا، وينبه الاستقبال', 'It sends the ambulance number at once and alerts the reception', 5.5)
await say('Python و FastAPI و PostgreSQL وموديل ذكاء اصطناعي قابل للتغيير', 'Python, FastAPI, PostgreSQL and a replaceable AI model', 4)
const end = Date.now()
const inputs = []
for (const { page, context, at } of opened) { const v = page.video(); await context.close(); inputs.push('-ss', String((from - at) / 1000), '-i', await v.path()) }
await browser.close()
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', '[0][1]hstack[t];[t][2]vstack', '-t', String((end - from) / 1000), '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', process.argv[2] ?? 'demo.mp4'])
console.log('Recorded.')

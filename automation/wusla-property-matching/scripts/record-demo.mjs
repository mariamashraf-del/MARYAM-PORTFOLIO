// Records the demo video from a freshly started demo: the buyers' page and the simulated CRM side by side.
// Needs Playwright and ffmpeg, which are not part of this project:
//   npx playwright@1 install chromium
//   docker compose down -v && docker compose up -d
//   node scripts/record-demo.mjs docs/demo.mp4
import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { chromium } = createRequire(import.meta.url)('playwright')
const dir = mkdtempSync(join(tmpdir(), 'wusla-'))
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
  Object.assign(d.style, { position: 'fixed', zIndex: 100, width: '22px', height: '22px', margin: '-11px 0 0 -11px', borderRadius: '50%', background: '#2260d2aa', pointerEvents: 'none', left: '-50px' })
  document.body.append(d)
  addEventListener('mousemove', (e) => { d.style.left = `${e.clientX}px`; d.style.top = `${e.clientY}px` })
})
const site = await open(1240, 860, dot), crm = await open(680, 860, dot), caption = await open(1920, 120)
await Promise.all([site.goto('http://localhost:8200'), crm.goto('http://localhost:8201'), caption.goto('http://localhost:8201/sim.css')])
await caption.setContent('<body style="margin:0;background:#11302a;color:#fff;font-family:system-ui;display:grid;place-content:center;text-align:center;height:120px"><p dir="rtl" style="margin:0;font-size:28px;font-weight:600"></p><p style="margin:0;font-size:20px;color:#d5e2de"></p>')
const wait = (s) => site.waitForTimeout(s * 1000)
const say = async (ar, en, s = 4) => { await caption.evaluate(([a, b]) => { const p = document.querySelectorAll('p'); p[0].textContent = a; p[1].textContent = b }, [ar, en]); await wait(s) }
const click = async (page, target) => { await target.scrollIntoViewIfNeeded(); const b = await target.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 20 }); await wait(0.3); await target.click() }
const write = async (text) => { const box = site.locator('#text'); await box.click(); await box.pressSequentially(text, { delay: 32 }); await click(site, site.locator('.box .main')) }

const from = Date.now()
await say('«وصلة» بيفهم العميل زي ما بيتكلم، ويوصله بالبيت والموظف المناسب', 'Wusla understands buyers in their own words, and links them to the right home and agent', 4.5)
await say('الشركة والبيوت والـ CRM هنا محاكاة', 'The agency, the homes and the CRM are simulated', 3)
await say('رسالة عادية، زي أي رسالة بتوصل لشركة عقارات', 'An ordinary message, like the ones agencies get every day', 0.5)
await write('عايزة شقة 3 أوض في المعادي أو مصر الجديدة لحد 7 مليون، ممكن نزود شوية. قريبة من مدرسة وفيها شمس، ومش دور أرضي')
await site.locator('table').waitFor()
await say('كل اللي اتفهم متعلّم عليه، وأي حاجة غلط بتتشال بضغطة', 'Everything understood is highlighted, and one click removes a mistake', 5.5)
await say('البيوت قصاد الطلبات: إيه الموجود، وإيه الناقص، والسعر زايد كام', 'Homes against wishes: what fits, what is missing, and how far over budget', 5.5)
await write('وعندي كلب كمان')
await site.locator('thead th').nth(3).waitFor()
await say('المحادثة بتكمل، والترتيب بيتغير', 'The conversation goes on, and the order changes', 4)
await click(site, site.locator('.go button').first())
await site.locator('.times label').first().waitFor()
await say('كل جملة عن البيت من بياناته. مفيش كلام من تأليف الذكاء الاصطناعي', 'Every sentence comes from the listing. Nothing is made up by AI', 4.5)
await say('والمواعيد دي فاضية فعلًا عند موظف عارف المنطقة', 'These times are free for an agent who knows the area', 0.5)
await click(site, site.locator('.times label').nth(4))
await site.locator('[name=name]').pressSequentially('سها كرم', { delay: 40 })
await site.locator('[name=phone]').pressSequentially('01000000301', { delay: 40 })
await click(site, site.locator('.agree input'))
await click(site, site.locator('.panel .main'))
await site.locator('.done').waitFor()
await crm.locator('article').first().waitFor()
await say('في نفس اللحظة عند المبيعات: العميل، وكلامه، والبيوت اللي شافها', 'At once in the CRM: the buyer, their words and the homes they saw', 6)
await click(crm, crm.getByRole('button', { name: 'استلام العميل' }).first())
await say('لو الموظف مااستلمش في 15 دقيقة، العميل بينتقل للي بعده', 'If the agent doesn’t accept within 15 minutes, the next one gets the lead', 4.5)
await click(site, site.locator('.shut'))
await click(site, site.locator('.brief .plain'))
await say('ولو مفيش حاجة مناسبة؟', 'And if nothing fits?', 0.5)
await write('فيلا في زايد لحد 10 مليون')
await site.locator('.relax').waitFor()
await say('بيوضح إيه اللي لو اتغيّر يفتح اختيارات، وكام بيت', 'It shows which change would open something, and how many homes', 5)
await click(site, site.locator('.relax button').first())
await wait(2.5)
await say('TypeScript و PostgreSQL وبحث بالمعنى وربط مع HubSpot وواتساب', 'TypeScript, PostgreSQL, search by meaning, HubSpot and WhatsApp', 4)
const end = Date.now()
const inputs = []
for (const { page, context, at } of opened) { const v = page.video(); await context.close(); inputs.push('-ss', String((from - at) / 1000), '-i', await v.path()) }
await browser.close()
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', '[0][1]hstack[t];[t][2]vstack', '-t', String((end - from) / 1000), '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', process.argv[2] ?? 'demo.mp4'])
console.log('Recorded.')

import { h } from './dom.js'

const $ = (id) => document.getElementById(id)
const random = () => `0100${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`
const full = { line: 'شارع سوريا عمارة 14 الدور التالت', area: 'المهندسين', city: 'الجيزة' }
const STORIES = [
  ['New customer', 'Full address. Takeed asks before it ships.', () => ({ name: 'سارة محمود', phone: random(), total: 850, ...full })],
  ['Address without a building', 'Say yes, then write “عمارة 22”.', () => ({ name: 'يوسف نبيل', phone: random(), total: 1350, line: 'شارع جامعة الدول العربية', area: 'المهندسين', city: 'الجيزة' })],
  ['Regular customer', 'Three accepted deliveries. Ships without a question.', () => ({ name: 'منى عادل', phone: '01000000011', total: 620, ...full })],
  ['Refused twice before', 'Even after a yes, a person must approve.', () => ({ name: 'كريم سامي', phone: '01000000012', total: 3400, line: 'شارع النصر عمارة 9', area: 'المعادي', city: 'القاهرة' })],
]
const names = new Map()
let state = { chats: [], parcels: [] }
let who = ''
let drawn = ''

async function call(path, body) {
  const r = await fetch(path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body) })
  const json = await r.json()
  if (!r.ok) throw new Error(json.error)
  return json
}
const problem = (text) => { $('problem').textContent = text ?? ''; $('problem').hidden = !text }

$('stories').replaceChildren(...STORIES.map(([name, text, make]) => h('button', { type: 'button', onclick: () => { for (const [k, v] of Object.entries(make())) $('order').elements[k].value = v; $('order').elements.payment_method.value = 'cod'; $('order').requestSubmit() } }, h('strong', {}, name), h('span', {}, text))))
for (const [k, v] of Object.entries(STORIES[0][2]())) $('order').elements[k].value = v

$('order').addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = Object.fromEntries(new FormData(e.target))
  const phone = `+2${f.phone.replace(/\D/g, '').replace(/^2(?=01)/, '')}`
  names.set(phone, f.name)
  try {
    await call('/api/checkout', { payment_method: f.payment_method, total: Number(f.total), customer: { name: f.name, phone: f.phone }, items: [{ sku: 'DEMO', name: 'طقم مجات سيراميك', quantity: 1, price: Number(f.total) }], address: { line: f.line, area: f.area, city: f.city } })
    who = phone
    problem()
    refresh()
  } catch (err) { problem(err.message) }
})
const send = async (body) => { if (!who) return problem('Place an order first.'); try { await call('/api/reply', { phone: who, ...body }); refresh() } catch (err) { problem(err.message) } }
$('write').addEventListener('submit', (e) => { e.preventDefault(); const t = e.target.elements.text; if (t.value.trim()) { void send({ text: t.value }); t.value = '' } })
$('voice').addEventListener('click', () => send({ voice: true }))
$('who').addEventListener('change', (e) => { who = e.target.value; draw() })
for (const s of document.querySelectorAll('[data-fault]')) s.addEventListener('change', () => call('/api/faults', Object.fromEntries([...document.querySelectorAll('[data-fault]')].map((x) => [x.dataset.fault, x.value]))))

function draw() {
  const key = JSON.stringify([state, who])
  if (key === drawn) return
  drawn = key
  const phones = [...new Set([...(who ? [who] : []), ...state.chats.map((c) => c.phone)])]
  $('who').replaceChildren(...(phones.length ? phones.map((p) => h('option', { value: p, selected: p === who }, names.has(p) ? `\u2068${names.get(p)}\u2069  \u2066${p}\u2069` : p)) : [h('option', { value: '' }, 'No customer yet')]))
  const lines = state.chats.find((c) => c.phone === who)?.lines ?? []
  const last = lines.findLast((l) => l.buttons.length)
  $('chat').replaceChildren(...(lines.length ? lines.map((l) => h('div', { class: l.from, dir: 'auto' }, l.text, l === last && h('div', { class: 'taps' }, l.buttons.map((b) => h('button', { onclick: () => send({ button: b.payload, reply_to: l.id }) }, b.title))))) : [h('p', { class: 'none' }, who ? 'Waiting for the shop…' : 'Messages from the shop appear here.')]))
  $('chat').scrollTop = $('chat').scrollHeight
  $('parcels').replaceChildren(...(state.parcels.length ? state.parcels.slice(0, 4).map((p) => h('li', {}, h('strong', {}, `${p.reference} for `, h('bdi', {}, p.name)), h('p', { dir: 'auto' }, p.address), h('p', { class: 'soft' }, `${p.tracking}, ${p.status}, collect ${p.cod} ${p.currency}`),
    p.status === 'on the way' && h('div', { class: 'acts' }, ...[['Delivered', 'delivered'], ['Refused at the door', 'refused']].map(([t, status]) => h('button', { class: 'button', onclick: async () => { await call(`/api/parcels/${p.tracking}`, { status }); refresh() } }, t))))) : [h('li', { class: 'soft' }, 'Confirmed orders become parcels here.')]))
}
async function refresh() {
  try {
    state = await call('/api/state')
    if (!who && state.chats.length) who = state.chats.at(-1).phone
    for (const s of document.querySelectorAll('[data-fault]')) if (document.activeElement !== s) s.value = state.faults[s.dataset.fault]
    draw()
  } catch { /* The next round will try again. */ }
}
await refresh()
setInterval(refresh, 1000)

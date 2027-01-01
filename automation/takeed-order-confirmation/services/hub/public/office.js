import { h } from './dom.js'

const $ = (id) => document.getElementById(id)
const NAMES = { new: 'New', awaiting_customer: 'Asked', needs_review: 'Needs you', confirmed: 'Confirmed', shipped: 'Shipped', delivered: 'Delivered', refused: 'Refused', cancelled: 'Cancelled' }
const TABS = { needs: ['Needs you', ['needs_review']], asked: ['Waiting for a reply', ['new', 'awaiting_customer']], going: ['On the way', ['confirmed', 'shipped']], done: ['Finished', ['delivered', 'refused', 'cancelled']] }
const PARTS = { city: 'City', area: 'Area', street: 'Street', building: 'Building', floor: 'Floor', landmark: 'Landmark' }
const INTENTS = { confirm: 'yes', cancel: 'cancel', change_address: 'address', postpone: 'later day', change_order: 'change the order', question: 'question', stop: 'no more messages', unclear: 'unclear' }
let data = null
let tab = 'needs'
let open = null
let shown = ''

async function call(path, body) {
  const r = await fetch(path, { method: body ? 'POST' : 'GET', headers: { 'X-Requested-With': 'takeed' }, body: body && JSON.stringify(body) })
  const json = await r.json()
  if (r.status === 401 && path !== '/api/login') { data = null; $('login').hidden = false; $('office').hidden = $('who').hidden = $('problems').hidden = true }
  if (!r.ok) throw new Error(json.error)
  return json
}
const money = (n, c) => `${new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(n)} ${c}`
const time = (t) => { const d = new Date(t); return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }
const until = (t) => { const m = Math.round((new Date(t) - Date.now()) / 60_000); return m < 1 ? 'in a moment' : m < 90 ? `in ${m} min` : m < 2880 ? `in ${Math.round(m / 60)} h` : `in ${Math.round(m / 1440)} days` }

/** Bars drawn from the letters of the order number. */
function bars(text) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  let x = 0
  for (const c of text) for (let b = 0, code = c.charCodeAt(0); b < 4; b++, code >>= 2) {
    const w = (code & 1) + 1
    const r = document.createElementNS(svg.namespaceURI, 'rect')
    for (const [k, v] of Object.entries({ x, y: 0, width: w, height: 30 })) r.setAttribute(k, v)
    svg.append(r)
    x += w + ((code >> 1) & 1) + 1
  }
  svg.setAttribute('viewBox', `0 0 ${x} 30`)
  svg.setAttribute('preserveAspectRatio', 'none')
  svg.setAttribute('class', 'bars')
  svg.setAttribute('width', x * 1.6)
  svg.setAttribute('aria-hidden', 'true')
  return svg
}

function drawList() {
  $('tabs').replaceChildren(...Object.entries(TABS).map(([key, [name, states]]) => h('button', { 'aria-pressed': String(tab === key), class: key === 'needs' && data.counts.needs_review ? 'urgent' : null, onclick: () => { tab = key; drawList() } }, name, h('b', {}, String(states.reduce((n, s) => n + (data.counts[s] ?? 0), 0))))))
  const rows = data.orders.filter((o) => TABS[tab][1].includes(o.status))
  const focus = document.activeElement?.dataset?.id
  $('list').replaceChildren(...(rows.length ? rows.map((o) => h('li', {}, h('button', { 'aria-current': String(o.id === open), 'data-id': o.id, onclick: () => show(o.id) },
    h('strong', { dir: 'auto' }, o.name), h('span', { class: 'soft' }, time(o.updated_at)),
    h('span', { class: 'why' }, o.status === 'needs_review' ? o.review_reason : `${o.shop_order_id}, ${money(o.total, o.currency)}${o.status === 'awaiting_customer' && o.next_action_at ? `, next step ${until(o.next_action_at)}` : tab === 'done' || tab === 'going' ? `, ${NAMES[o.status].toLowerCase()}` : ''}`)))) : [h('li', { class: 'empty soft' }, tab === 'needs' ? 'Nothing needs you right now.' : 'No orders here.')]))
  if (focus) $('list').querySelector(`[data-id="${focus}"]`)?.focus()
}

function actions(o) {
  const say = h('p', { class: 'error', role: 'alert', hidden: true })
  const run = async (e, body) => {
    const box = e.target.closest('.acts')
    for (const b of box.querySelectorAll('button')) b.disabled = true
    try { await call(`/api/orders/${o.id}/actions`, body); say.hidden = true; setTimeout(refresh, 700) } catch (err) { say.textContent = err.message; say.hidden = false }
    setTimeout(() => { for (const b of box.querySelectorAll('button')) b.disabled = false }, 1500)
  }
  const button = (text, body, main) => h('button', { class: `button${main ? ' main' : ''}`, onclick: (e) => run(e, typeof body === 'function' ? body() : body) }, text)
  if (o.status === 'needs_review') {
    const fields = Object.entries(PARTS).map(([k, name]) => h('label', {}, name, h('input', { name: k, value: o.address[k] ?? '', dir: 'auto', maxlength: 120 })))
    const form = h('div', { class: 'fix' }, fields)
    const address = () => Object.fromEntries([...form.querySelectorAll('input')].map((i) => [i.name, i.value.trim()]).filter(([, v]) => v))
    const edit = o.address_missing.length > 0 || Object.keys(o.address).length === 0
    return h('div', { class: 'need' }, h('h2', {}, o.review_reason), h('p', {}, h('a', { href: `tel:${o.customer.phone}` }, `Call ${o.customer.phone}`)), edit && form,
      h('div', { class: 'acts' }, button('Approve and ship', () => ({ action: 'approve', ...(edit && { address: address() }) }), true), !o.customer.opted_out && button('Ask the customer again', { action: 'ask_again' }), button('Cancel the order', { action: 'cancel' })), say)
  }
  if (o.status === 'awaiting_customer') return h('div', { class: 'acts' }, button('Remind now', { action: 'remind' }), button('Cancel the order', { action: 'cancel' }), say)
  if (o.status === 'confirmed' && o.deliver_on) return h('div', { class: 'acts' }, button('Ship it today', { action: 'ship_now' }), button('Cancel the order', { action: 'cancel' }), say)
  return null
}

function drawDetail({ order: o, messages, events }) {
  const a = o.address
  const line = Object.keys(PARTS).map((k) => a[k]).filter(Boolean).join('، ') || o.address_text
  const reading = (r) => r && h('small', {}, `Read as: ${INTENTS[r.intent]}, ${Math.round(r.confidence * 100)}% sure`, r.dropped?.length ? `. Left out, not in the text: ${r.dropped.join(', ')}` : '')
  $('detail').replaceChildren(
    h('article', { class: 'label' },
      h('div', {}, h('h1', {}, o.shop_order_id), h('p', {}, o.items.map((i) => `${i.quantity} × ${i.name}`).join(', '))),
      h('div', { class: 'money' }, h('b', {}, money(o.total, o.currency)), o.payment === 'cod' ? 'to pay on delivery' : 'paid online'),
      h('div', { class: 'to' }, h('div', {}, h('p', { dir: 'auto' }, o.customer.name), h('p', { dir: 'auto' }, line), o.address_missing.length > 0 && h('p', { class: 'error' }, `Missing: ${o.address_missing.join(', ')}`), o.deliver_on && h('p', {}, `For ${new Date(`${o.deliver_on}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`)),
        h('div', { class: 'stamp', 'data-s': o.status }, NAMES[o.status]), h('div', {}, bars(o.tracking ?? o.shop_order_id), h('p', { class: 'soft' }, o.tracking ? `Parcel ${o.tracking}` : 'No parcel yet')))),
    actions(o) ?? '',
    h('div', { class: 'cols' },
      h('section', { class: 'box' }, h('h2', {}, 'Conversation'), messages.length ? h('ul', { class: 'talk' }, messages.map((m) => h('li', { class: m.direction, dir: 'auto' }, m.body || `(${m.kind})`, h('small', { dir: 'ltr' }, `${time(m.created_at)}${m.direction === 'out' ? `, ${m.status}` : ''}`), h('span', { dir: 'ltr' }, reading(m.reading))))) : h('p', { class: 'soft' }, 'No messages for this order.')),
      h('div', {},
        o.risk_score !== null && h('section', { class: 'box' }, h('h2', {}, 'Risk'), h('div', { class: 'score' }, h('b', {}, String(o.risk_score)), `of 100, ${o.risk_band}`), h('div', { class: 'meter', 'aria-hidden': 'true' }, h('i', { style: `width:${o.risk_score}%` })),
          h('ul', { class: 'risk' }, o.risk_reasons.map((r) => h('li', {}, h('b', {}, r.points > 0 ? `+${r.points}` : `−${-r.points}`), r.text)))),
        h('section', { class: 'box' }, h('h2', {}, 'What happened'), h('ol', { class: 'trail' }, events.map((e) => h('li', {}, h('span', { class: 'soft' }, time(e.at)), h('div', {}, e.what, h('span', { class: 'soft' }, `, ${e.actor}`)))))))),
  )
}

async function show(id) {
  open = id
  shown = ''
  drawList()
  await loadDetail()
  if (matchMedia('(max-width: 799px)').matches) $('detail').scrollIntoView()
}
async function loadDetail() {
  if (!open) return $('detail').replaceChildren(h('div', { class: 'box' }, h('h2', {}, 'Choose an order'), h('p', { class: 'soft' }, 'You will see the conversation, why it was scored the way it was, and every step so far.')))
  const d = await call(`/api/orders/${open}`)
  const key = JSON.stringify(d)
  // Only draw again when something changed, and never under someone who is typing.
  if (key === shown || (shown && $('detail').contains(document.activeElement) && document.activeElement.tagName === 'INPUT')) return
  shown = key
  drawDetail(d)
}
function drawProblems() {
  const box = $('problems')
  const stuck = data.queue.oldest > 60
  box.hidden = !data.failed.length && !stuck
  box.replaceChildren(h('ul', {}, stuck && h('li', {}, `${data.queue.waiting} events are waiting, the oldest for ${Math.round(data.queue.oldest / 60)} min. Check that n8n is running.`),
    data.failed.map((f) => h('li', {}, `A ${f.kind} event failed three times: ${f.last_error}`, h('button', { class: 'button', onclick: async (e) => { e.target.disabled = true; await call(`/api/events/${f.id}/retry`, {}); refresh() } }, 'Try again')))))
}
async function refresh() {
  try {
    if (!data && !(await call('/api/me')).name) return void ($('login').hidden = false)
    data = await call('/api/orders')
    $('login').hidden = true
    $('office').hidden = $('who').hidden = false
    $('name').textContent = data.name
    $('reader').textContent = data.ai === 'offline-rules' ? 'Replies read by word lists, no AI connected' : `Replies read by ${data.ai}`
    drawList()
    drawProblems()
    await loadDetail()
  } catch { /* The sign-in form is showing, or the next round will try again. */ }
}

$('login').querySelector('form').addEventListener('submit', async (e) => {
  e.preventDefault()
  const error = e.target.querySelector('.error')
  try { await call('/api/login', Object.fromEntries(new FormData(e.target))); error.hidden = true; e.target.reset(); await refresh() } catch (err) { error.textContent = err.message; error.hidden = false }
})
$('logout').addEventListener('click', async () => { await call('/api/logout', {}); open = null; await refresh() })
await refresh()
setInterval(() => { if (data && !document.hidden) refresh() }, 2000)

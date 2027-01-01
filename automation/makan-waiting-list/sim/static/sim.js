const $ = (id) => document.getElementById(id)
const post = (path, body) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) })
const make = (tag, text, props) => Object.assign(document.createElement(tag), { textContent: text ?? '' }, props)
const drawn = new Map()
let order = ''

function phone(p) {
  const el = make('section', '', { className: 'phone' }), head = make('h2'), chat = make('div', '', { className: 'chat' }), form = make('form')
  const input = make('input', '', { maxLength: 500, dir: 'auto', placeholder: /^[\x00-\x7f]+$/.test(p.name) ? 'Write a message' : 'اكتب رسالة' })
  input.setAttribute('aria-label', `Message from ${p.name}`)
  head.append(make('bdi', p.name), make('bdi', p.phone, { dir: 'ltr' }))
  form.append(input, make('button', 'Send'))
  form.onsubmit = async (e) => { e.preventDefault(); const text = input.value.trim(); if (!text) return; input.value = ''; await post('/api/reply', { phone: p.phone, text }); refresh() }
  el.append(head, chat, form)
  return { el, chat, seen: '' }
}

async function refresh() {
  const s = await fetch('/api/state').then((r) => r.json()).catch(() => null)
  if (!s) return
  for (const e of document.querySelectorAll('[data-fault]')) if (document.activeElement !== e) e.value = s.faults[e.dataset.fault]
  $('everyone').disabled = s.open_offers < 1
  $('everyone').textContent = s.open_offers > 1 ? `All ${s.open_offers} tap yes at once` : 'Everyone taps yes at once'
  for (const p of s.phones) {
    if (!drawn.has(p.phone)) drawn.set(p.phone, phone(p))
    const d = drawn.get(p.phone), now = JSON.stringify(p.chat)
    if (d.seen === now && d.seen) continue
    d.seen = now
    d.el.classList.toggle('quiet', !p.chat.length)
    d.chat.replaceChildren(...p.chat.flatMap((m, i) => {
      const out = [make('p', m.text, { className: m.from, dir: 'auto' })]
      if (m.buttons?.length && i === p.chat.length - 1) {
        const box = make('div')
        box.append(...m.buttons.map((b) => make('button', b.title, { onclick: async (e) => { e.target.disabled = true; await post('/api/reply', { phone: p.phone, button: b.id }); refresh() } })))
        out.push(box)
      }
      return out
    }))
    d.chat.scrollTop = d.chat.scrollHeight
  }
  // Phones move to the front with their first message, and then stay where they are.
  const first = (p) => p.chat[0]?.at ?? Infinity
  const sorted = [...s.phones].sort((a, b) => first(a) - first(b) || 0), key = sorted.filter((p) => p.chat.length).map((p) => p.phone).join()
  if (key !== order || !$('phones').children.length) { order = key; $('phones').append(...sorted.map((p) => drawn.get(p.phone).el)) }
}
$('everyone').onclick = async () => { $('everyone').disabled = true; await post('/api/everyone'); refresh() }
for (const e of document.querySelectorAll('[data-fault]')) e.onchange = () => post('/api/faults', Object.fromEntries([...document.querySelectorAll('[data-fault]')].map((x) => [x.dataset.fault, x.value])))
refresh()
setInterval(refresh, 700)

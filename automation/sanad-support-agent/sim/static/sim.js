const $ = (id) => document.getElementById(id)
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text ?? '', className: cls ?? '' })
const STATUS = { preparing: 'بيتجهز / preparing', shipped: 'اتشحن / shipped', delivered: 'اتسلّم / delivered', cancelled: 'ملغي / cancelled' }
let s, last
const control = async (b) => { await fetch('control', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); refresh() }
async function refresh() {
  s = await (await fetch('state')).json()
  const now = JSON.stringify(s)
  if (now === last) return
  last = now
  $('down').textContent = s.down ? 'المتجر واقف. شغله / Shop is down. Start it' : 'وقّف المتجر / Take the shop down'
  $('down').setAttribute('aria-pressed', s.down)
  $('phones').replaceChildren(...Object.entries(s.customers).map(([phone, c]) => {
    const li = el('li'), code = s.sms.findLast((m) => m.to === phone), number = el('span', phone.replace('+2', ''))
    number.dir = 'ltr'
    li.append(el('b', c.name), ' ', number, ' ', code ? el('b', code.text.replace('Seraj: ', ''), 'code') : el('span', 'لسه ماطلبش كود / no code yet'))
    return li
  }))
  $('orders').replaceChildren(...s.orders.map((o) => {
    const tr = el('tr')
    const cells = [o.id, Object.values(s.customers).find((c) => c.id === o.customer).name, STATUS[o.status], o.items.map((i) => `${i.name_ar} ×${i.quantity}`).join('، '), o.address, o.refunds.map((r) => `رجع ${r.amount} (${r.reference})`).join('، ')]
    tr.append(...cells.map((c) => el('td', c)))
    return tr
  }))
  $('tickets').replaceChildren(...(s.tickets.length ? s.tickets.map((t) => { const li = el('li'); li.append(el('b', `#${t.id} ${t.subject}`), Object.assign(el('pre', t.body), { dir: 'auto' })); return li }) : [el('li', 'لسه مفيش / none yet')]))
}
$('down').onclick = () => control({ down: !s.down })
$('reset').onclick = () => control({ reset: true })
setInterval(refresh, 1500); refresh()

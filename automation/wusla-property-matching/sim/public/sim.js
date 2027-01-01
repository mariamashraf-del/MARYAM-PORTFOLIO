const $ = (s) => document.querySelector(s)
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k.filter(Boolean)); return e }
const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json())
const STAGES = { appointmentscheduled: ['لسه محدش استلم', 'new'], qualifiedtobuy: ['تم الاستلام', 'ok'], closedlost: ['اتقفل', 'lost'] }
let last = '', lastPhone = ''
const change = (d, property, value) => async () => { await post(`/crm/deals/${d.id}`, { property, value }); draw() }
async function draw() {
  const s = await fetch('/crm').then((r) => r.json())
  const j = JSON.stringify(s)
  if (j !== last && !document.activeElement?.closest?.('article select')) {
    last = j
    $('#deals').replaceChildren(...(s.deals.length ? s.deals.map((d) => {
      const [stage, cls] = STAGES[d.dealstage] ?? [d.dealstage, '']
      const pick = el('select', { ariaLabel: 'الموظف المسؤول' }, ...[['', 'من غير موظف'], ...s.owners].map(([v, n]) => el('option', { value: v, textContent: n, selected: v === (d.hubspot_owner_id ?? '') })))
      pick.style.cssText = 'width:auto;margin:0'
      pick.onchange = () => { pick.blur(); change(d, 'hubspot_owner_id', pick.value)() }
      const note = el('div', { className: 'note', innerHTML: d.notes.join('<hr>') }) // Wusla escapes what visitors write; the tests check it.
      return el('article', {}, el('h3', { textContent: d.dealname }), el('div', { className: 'row' }, el('span', { className: `stage ${cls}`, textContent: stage }), pick, el('span', { dir: 'ltr', textContent: d.contacts[0]?.phone ?? '' })),
        d.dealstage === 'appointmentscheduled' && el('div', { className: 'row' }, el('button', { className: 'main', textContent: 'استلام العميل', onclick: change(d, 'dealstage', 'qualifiedtobuy') }), el('button', { textContent: 'مش مهتم', onclick: change(d, 'dealstage', 'closedlost') })), note)
    }) : [el('p', { className: 'empty', textContent: 'لسه مفيش عملاء. احجز معاينة من صفحة وصلة، أو ابعت رسالة من هنا.' })]))
  }
  const m = await fetch(`/phone?number=${encodeURIComponent($('#number').value)}`).then((r) => r.json())
  const k = JSON.stringify(m) + $('#number').value
  if (k !== lastPhone) { lastPhone = k; $('#phone').replaceChildren(...m.map((x) => el('p', { className: x.from, textContent: x.body, dir: 'auto' }))); $('#phone').scrollTop = 1e6 }
}
$('#wa').onsubmit = async (e) => { e.preventDefault(); const t = e.target.text.value; e.target.reset(); await post('/phone', { number: $('#number').value, text: t }); draw() }
$('#portal').onsubmit = async (e) => { e.preventDefault(); const f = e.target; const r = await post('/portal', { ...Object.fromEntries(new FormData(f)), lang: undefined }); f.querySelector('[role=status]').textContent = r.status === 202 ? 'اتبعت. هيظهر عند فريق المبيعات.' : 'اترفض. راجع رقم الموبايل.' }
$('#number').onchange = draw
draw(); setInterval(() => draw().catch(() => {}), 1000)

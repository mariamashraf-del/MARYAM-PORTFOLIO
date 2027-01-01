const T = {
  title: ['العالم حوالين ميزان', 'The world around Mizan'], text: ['كل حاجة هنا محاكاة: الموردين، ونظام المشتريات، وGoogle Sheets. الشركات والأسماء مخترعة. سيرفر البريد حقيقي، بس مابيبعتش حاجة للإنترنت.', 'Everything here is simulated: the suppliers, the ordering system and Google Sheets. All companies are invented. The mail server is a real one, but sends nothing to the internet.'],
  send: ['ابعت فاتورة كمورد', 'Send an invoice as a supplier'], go: ['ابعت', 'Send'], sent: ['اتبعتت', 'Sent'], sheet: ['Google Sheets', 'Google Sheets'], empty: ['لسه فاضي.', 'Still empty.'], letters: ['الرسايل اللي وصلت للموردين وللمدير', 'Mail to the suppliers and the manager'], down: ['وقّف خدمة', 'Stop a service'],
  downText: ['عشان تشوف إن مفيش حاجة بتضيع، وبتكمل لما الخدمة ترجع.', 'To see that nothing is lost, and that work goes on when it is back.'], erp: ['نظام المشتريات', 'Ordering system'], sheet_: ['Google Sheets', 'Google Sheets'], ai: ['الـ AI', 'AI'],
}
let lang = 'ar', last = ''
try { lang = localStorage.getItem('mizan-lang') ?? 'ar' } catch { /* storage is off */ }
const t = (k) => T[k][lang === 'ar' ? 0 : 1], $ = (id) => document.getElementById(id)
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.flat()); return e }
async function draw(force) {
  const s = await fetch('state').then((r) => r.json()), letters = force && !last ? [] : await fetch('letters').then((r) => r.json())
  const now = lang + JSON.stringify([s.documents, s.sheet, s.down, letters])
  if (!force && now === last) return
  last = now
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t)
  $('lang').textContent = lang === 'ar' ? 'English' : 'العربية'
  if (force) $('docs').replaceChildren(...s.documents.map((d) => {
    const b = el('button', { textContent: t('go'), onclick: async () => { b.disabled = true; const r = await fetch(`send/${d.n}`, { method: 'POST' }); b.textContent = r.ok ? t('sent') : t('go'); setTimeout(() => { b.disabled = false; b.textContent = t('go') }, 1500) } })
    return el('li', {}, el('div', {}, el('b', { textContent: d.about[lang === 'ar' ? 0 : 1] }), el('br'), el('small', {}, lang === 'ar' ? d.supplier : d.supplier_en, ' ', el('a', { href: `file/${d.n}`, target: '_blank', textContent: 'PDF' }))), b)
  }))
  const tabs = Object.entries(s.sheet)
  $('sheet').replaceChildren(...(tabs.length ? tabs.flatMap(([tab, rows]) => [el('b', { textContent: tab }), el('table', { dir: 'ltr' }, rows.map((r, n) => el('tr', {}, r.map((c) => el(n ? 'td' : 'th', { textContent: c })))))]) : [t('empty')]))
  const open = new Set([...document.querySelectorAll('#letters details[open]')].map((d) => d.dataset.id))
  $('letters').replaceChildren(...(letters.length ? letters.reverse().map((m) => { const d = el('details', { open: open.has(m.id) }, el('summary', {}, `${m.subject} `, el('small', {}, el('bdi', { textContent: m.to }))), el('pre', { dir: 'auto', textContent: m.body })); d.dataset.id = m.id; return d }) : [t('empty')]))
  $('down').replaceChildren(...[['erp', 'erp'], ['sheet', 'sheet_'], ['ai', 'ai']].map(([name, label]) => el('label', {}, el('input', { type: 'checkbox', checked: s.down.includes(name), onchange: () => control() , name }), t(label))))
}
const control = () => fetch('control', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ down: [...document.querySelectorAll('#down input:checked')].map((i) => i.name) }) })
$('lang').onclick = () => { lang = lang === 'ar' ? 'en' : 'ar'; try { localStorage.setItem('mizan-lang', lang) } catch { /* storage is off */ } draw(true) }
draw(true)
setInterval(() => document.hidden || draw(false).catch(() => {}), 2500)

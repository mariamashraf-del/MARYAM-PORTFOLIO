import { WORDS, FINDING, FIELD, EVENT, ERROR, sentence } from './words.js'

/** Text always goes in as text, never as HTML. */
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props)
  e.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false))
  return e
}
const $ = (id) => document.getElementById(id)
const store = { get: () => { try { return localStorage.getItem('mizan-lang') } catch { return null } }, set: (v) => { try { localStorage.setItem('mizan-lang', v) } catch { /* storage is off */ } } }
let lang = store.get() ?? 'ar'
const i = () => (lang === 'ar' ? 0 : 1)
const t = (k) => WORDS[k]?.[i()] ?? k
const money = (n) => (n === null || n === undefined ? '' : String(n).replace(/^(-?)(\d+)(?:\.(\d+))?$/, (_, s, a, b) => `${s}${a.replace(/\B(?=(\d{3})+$)/g, ',')}.${(b ?? '').slice(0, 2).padEnd(2, '0')}`))
const count = (n) => (n === null || n === undefined ? '' : String(n).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '').replace(/\B(?=(\d{3})+(?!\d))(?<!\.\d*)/g, ','))
const when = (s) => new Date(s).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const num = (s) => el('bdi', { className: 'num', dir: 'ltr', textContent: s })

let me = null, doc = null, pick = null, last = ''

async function api(path, body, raw) {
  const res = await fetch(path, body === undefined ? {} : raw ? { method: 'POST', ...raw, body } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (res.status === 401 && path !== 'api/login') { me = null; show() }
  if (!res.ok) throw Object.assign(new Error(typeof data.detail === 'string' ? data.detail : 'error'), { status: res.status })
  return data
}
let fade
const toast = (text) => { $('toast').textContent = text; clearTimeout(fade); fade = setTimeout(() => ($('toast').textContent = ''), 5000) }
/** Runs a decision, and always shows the state the server has now. */
async function act(button, work, done) {
  button.disabled = true
  let redraw = true
  try { await work(); if (done) toast(done) } catch (e) {
    toast(ERROR[e.message]?.[i()] ?? t('failed'))
    redraw = ['changed', 'decided_already'].includes(e.message) // otherwise what was typed stays
  }
  button.disabled = false
  if (redraw) await refresh(true)
}

// ---- list ----
const GROUPS = [['needs_person', ['needs_person']], ['reading', ['new', 'read']], ['returned', ['returned']], ['approved', ['approved']], ['closed', ['rejected', 'filed', 'same_file']]]
function drawList(rows) {
  const file = el('input', { type: 'file', accept: '.pdf,.png,.jpg,.jpeg', hidden: true })
  file.onchange = () => file.files[0] && act(add, () => api('api/upload', file.files[0], { headers: { 'X-Name': encodeURIComponent(file.files[0].name) } }), t('uploaded'))
  const add = el('button', { textContent: t('upload'), onclick: () => file.click() })
  const open = rows.filter((r) => r.status === 'needs_person').length
  $('list').replaceChildren(
    el('div', { className: 'top' }, el('div', {}, el('h1', { textContent: open ? t('open')(open) : t('allDone') }), el('p', { className: 'soft' }, t('sendTo'), ' ', el('bdi', { textContent: me.address }))), el('div', {}, add, file)),
    ...GROUPS.map(([name, states]) => {
      const mine = rows.filter((r) => states.includes(r.corrected && r.status === 'returned' ? 'filed' : r.status))
      return mine.length ? el('section', { className: 'group' }, el('h2', { textContent: `${t(name)} (${mine.length})` }), mine.map(item)) : null
    }).filter(Boolean),
  )
}
function item(r) {
  const why = r.status === 'approved' ? (r.auto ? t('autoOk') : t('okBy')(r.decided_by)) : r.status === 'needs_person' ? [...new Set(r.codes)].map((c) => FINDING[c][i()]).join(lang === 'ar' ? '، ' : ', ')
    : r.corrected ? t('hasCorrection') : r.problem ? t('waitingFor') : t(`is_${r.status}`)
  return el('button', { className: 'item', onclick: () => (location.hash = r.id) },
    el('b', { textContent: (lang === 'ar' ? r.name_ar : r.name_en) ?? r.sender ?? r.file_name }), el('span', {}, el('bdi', { textContent: r.number ?? '' })), num(money(r.total)),
    el('span', { className: r.status === 'needs_person' ? 'red' : 'soft', textContent: why }))
}

// ---- one invoice ----
const PLACE = { price_high: 'price', quantity_high: 'quantity', not_ordered: 'item', line_sum: 'amount', net_sum: 'net', tax_sum: 'tax', total_sum: 'total', bank_changed: 'iban', duplicate: 'number', maybe_duplicate: 'total', order_unknown: 'order', order_other_supplier: 'order', supplier_unknown: 'tax_no', over_clerk_limit: null }
const isBad = (name, line) => doc.findings.some((f) => PLACE[f.code] === name && (f.line ?? null) === (line ?? null))
const source = (name, line) => (line === undefined || line === null ? doc.fields[name] : doc.lines[line][name]) ?? { value: null, words: [] }
const canEdit = () => doc.status === 'needs_person' && doc.pages.length > 0

/** A value: pointing at it shows its place on the paper, pressing it lets you correct it. */
function value(name, line, format = (v) => v) {
  const s = source(name, line)
  const b = el('button', { className: `value num${s.value === null ? ' none' : isBad(name, line) ? ' bad-value' : ''}`, textContent: s.value === null ? t('notRead') : format(s.value), title: canEdit() ? t('correctIt') : t(`by_${s.by}`) ?? '' })
  b.style.whiteSpace = name === 'iban' || name === 'item' ? 'normal' : ''
  if (name !== 'item') b.dir = 'ltr'
  b.onmouseenter = b.onfocus = () => light(s.words)
  b.onmouseleave = b.onblur = () => light([])
  b.onclick = () => { light(s.words, true); if (canEdit()) startPick(name, line) }
  return b
}
const NS = 'http://www.w3.org/2000/svg'
function rect(w, cls, pad = 0.003) {
  const r = document.createElementNS(NS, 'rect')
  const [id, , , x0, y0, x1, y1] = w
  for (const [k, v] of Object.entries({ x: x0 - pad, y: y0 - pad, width: x1 - x0 + pad * 2, height: y1 - y0 + pad * 2, class: cls })) r.setAttribute(k, v)
  r.dataset.id = id
  return r
}
function light(ids, go = false) {
  for (const r of document.querySelectorAll('.now')) r.remove()
  for (const id of ids) {
    const w = doc.words[id], layer = w && document.querySelector(`.page[data-n="${w[1]}"] .marks`)
    if (layer) layer.append(rect(w, 'now'))
  }
  if (go) document.querySelector('.now')?.scrollIntoView({ block: 'center' })
}
function drawPaper() {
  const bad = new Set(), read = new Set()
  const collect = (name, line) => { for (const id of source(name, line).words) (isBad(name, line) ? bad : read).add(id) }
  for (const f of Object.keys(doc.fields)) collect(f)
  doc.lines.forEach((_, n) => ['item', 'quantity', 'price', 'amount'].forEach((f) => collect(f, n)))
  const pages = doc.pages.map((p) => {
    const svg = document.createElementNS(NS, 'svg'), marks = document.createElementNS(NS, 'g')
    svg.setAttribute('viewBox', `0 0 1 ${p.ratio}`)
    svg.setAttribute('preserveAspectRatio', 'none')
    marks.setAttribute('class', 'marks')
    svg.append(marks)
    for (const w of doc.words.filter((w) => w[1] === p.n)) {
      if (bad.has(w[0])) svg.append(rect(w, 'bad', 0.006))
      else if (read.has(w[0])) {
        const l = document.createElementNS(NS, 'line')
        for (const [k, v] of Object.entries({ x1: w[3], x2: w[5], y1: w[6] + 0.002, y2: w[6] + 0.002, class: 'read' })) l.setAttribute(k, v)
        svg.append(l)
      }
      const h = rect(w, 'hit')
      h.onclick = () => pick && toggle(w[0], h)
      svg.append(h)
    }
    const page = el('div', { className: 'page' }, el('img', { src: `api/documents/${doc.id}/pages/${p.n}.png`, alt: t('pageOf')(p.n + 1) }), svg)
    page.dataset.n = p.n
    return page
  })
  $('paper').replaceChildren(...(pages.length ? pages : [el('p', { className: 'soft', textContent: t('noPaper') })]))
  $('paper').classList.toggle('picking', !!pick)
  if (pick) $('paper').prepend(pickNote())
}
function startPick(name, line) { pick = { name, line, words: [] }; drawPaper(); light(source(name, line).words, true); $('typed')?.focus({ preventScroll: true }) }
const stopPick = () => { pick = null; drawPaper() }
function toggle(id, h) {
  if (['item', 'date', 'iban', 'number'].includes(pick.name)) { pick.words = pick.words.includes(id) ? pick.words.filter((w) => w !== id) : [...pick.words, id]; h.classList.toggle('on') } else { pick.words = [id]; save() }
}
function save(typed) {
  const { name, line, words } = pick
  act($('sheet'), () => api(`api/documents/${doc.id}/correct`, { version: doc.version, name, line: line ?? null, words: [...words].sort((a, b) => a - b), typed: typed ?? null }), t('corrected'))
}
function pickNote() {
  const typed = el('input', { id: 'typed', dir: 'ltr', placeholder: t('orType') })
  const form = el('form', { className: 'picknote', onsubmit: (e) => { e.preventDefault(); if (typed.value.trim()) save(typed.value); else if (pick.words.length) save() } },
    el('b', { textContent: t('clickOn')(FIELD[pick.name][i()]) }), typed, el('button', { textContent: t('save') }), el('button', { type: 'button', className: 'link', textContent: t('cancel'), onclick: stopPick }))
  return form
}

const fact = (label, ...v) => el('div', {}, el('dt', { textContent: label }), el('dd', {}, ...v))
function table() {
  const columns = ['item', 'ordered', 'received', 'quantity', 'price', 'amount']
  const orderLines = doc.order_data?.lines ?? []
  const rows = doc.lines.map((l, n) => {
    const name = l.sku ? el('div', {}, lang === 'ar' ? l.name_ar : l.name_en) : null
    const choose = !l.sku && doc.status === 'needs_person' && orderLines.length
      ? el('select', { ariaLabel: t('isItem'), onchange: (e) => e.target.value && act(e.target, () => api(`api/documents/${doc.id}/link`, { version: doc.version, line: n, sku: e.target.value }), t('linked')) },
        el('option', { value: '', textContent: t('isItem') }), orderLines.map((o) => el('option', { value: o.sku, textContent: lang === 'ar' ? o.name_ar : o.name_en }))) : null
    return el('tr', {}, el('td', {}, name ?? value('item', n), choose),
      el('td', { className: 'n order' }, l.sku ? [num(count(l.ordered)), el('br'), num(money(l.price_agreed))] : ''),
      el('td', { className: 'n order' }, l.sku ? [num(count(l.received)), Number(l.before) ? el('div', { className: 'small soft', textContent: t('before')(count(l.before)) }) : null] : ''),
      el('td', { className: 'n' }, value('quantity', n, count)), el('td', { className: 'n' }, value('price', n, money)), el('td', { className: 'n' }, value('amount', n, money)))
  })
  const sums = ['net', 'tax', 'total'].map((f) => el('tr', { className: `paid${f === 'total' ? ' last' : ''}` }, el('td', { colSpan: 5, textContent: FIELD[f][i()] }), el('td', { className: 'n' }, value(f, undefined, money))))
  return el('div', { className: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, columns.map((c, n) => el('th', { className: n ? (n < 3 ? 'n order' : 'n') : '', textContent: t(`col_${c}`) })))), el('tbody', {}, rows, sums)))
}

// Only these are the supplier's to correct. A changed bank account is never discussed by email.
const FOR_SUPPLIER = ['price_high', 'quantity_high', 'not_ordered', 'line_sum', 'net_sum', 'tax_sum', 'total_sum', 'order_missing']
function decisions() {
  if (doc.status !== 'needs_person') {
    const again = ['rejected', 'filed', 'returned'].includes(doc.status) ? el('button', { textContent: t('reopen'), onclick: (e) => act(e.target, () => api(`api/documents/${doc.id}/reopen`, {})) }) : null
    return again ? el('div', { className: 'act' }, el('div', {}, again)) : null
  }
  const codes = doc.findings.map((f) => f.code), post = (path, body) => api(`api/documents/${doc.id}/${path}`, { version: doc.version, ...body })
  const paid = doc.findings.some((f) => f.code === 'duplicate' && f.approved)
  const allowed = !paid && (doc.need !== 'nobody') && (doc.need !== 'manager' || me.role === 'manager')
  const reason = el('input', { id: 'reason', placeholder: t('reasonHint') }), called = el('input', { type: 'checkbox', id: 'called' })
  const needsReason = codes.some((c) => !['over_auto_limit', 'over_clerk_limit'].includes(c))
  const ok = allowed && el('button', { className: 'main', textContent: needsReason ? t('approveAnyway') : t('approve'), onclick: (e) => act(e.target, () => post('approve', { reason: reason.value, called: called.checked }), t('approvedNow')) })
  const ask = doc.supplier && codes.some((c) => FOR_SUPPLIER.includes(c)) && el('button', { className: allowed && !needsReason ? '' : 'main', textContent: t('ask'), onclick: openLetter })
  if (ok && needsReason) ok.className = ''
  const no = el('button', { textContent: t('reject'), onclick: (e) => act(e.target, () => post('close', { status: 'rejected', reason: reason.value }), t('rejectedNow')) })
  const file = codes.some((c) => ['not_invoice', 'missing', 'unreadable'].includes(c)) && el('button', { className: doc.supplier && !codes.includes('not_invoice') ? '' : 'main', textContent: t('fileIt'), onclick: (e) => act(e.target, () => post('close', { status: 'filed' }), t('filedNow')) })
  const note = paid ? t('paidAlready') : doc.need === 'nobody' && !codes.includes('not_invoice') && !codes.includes('unreadable') ? t('solveFirst') : doc.need === 'manager' && me.role !== 'manager' ? t('managerOnly') : null
  return el('div', { className: 'act' }, note && el('p', { textContent: note }),
    codes.includes('bank_changed') && allowed && el('label', { className: 'tick' }, called, el('span', { textContent: t('calledThem') })),
    (needsReason || paid) && el('label', {}, el('span', { textContent: t('reason') }), reason),
    el('div', { className: 'row' }, ask, ok, file, no))
}
async function openLetter() {
  let l
  try { l = await api(`api/documents/${doc.id}/letter`) } catch { return toast(t('failed')) }
  const box = $('box'), subject = el('input', { value: l.subject, required: true, dir: 'auto' }), body = el('textarea', { rows: 13, value: l.body, required: true, dir: 'auto' }), version = doc.version
  const send = el('button', { className: 'main', textContent: t('send') })
  box.replaceChildren(el('form', { onsubmit: (e) => { e.preventDefault(); box.close(); act(send, () => api(`api/documents/${doc.id}/ask`, { version, subject: subject.value, body: body.value }), t('asked')) } },
    el('h2', { textContent: t('ask') }), el('p', { className: 'soft' }, t('letterTo'), ' ', el('bdi', { textContent: l.to })), el('label', {}, el('span', { textContent: t('subject') }), subject), el('label', {}, el('span', { textContent: t('letter') }), body),
    el('div', { className: 'row' }, send, el('button', { type: 'button', textContent: t('cancel'), onclick: () => box.close() }))))
  box.showModal()
}

function drawSheet() {
  const s = doc.supplier, hasFacts = Object.values(doc.fields).some((f) => f.value), link = (id) => el('a', { href: `#${id}`, textContent: `#${id}` })
  const status = doc.status === 'approved' ? (doc.decided_name ? t('okBy')(doc.decided_name) : t('autoOk')) : doc.status === 'needs_person' ? null : t(`is_${doc.status}`)
  $('sheet').replaceChildren(...[
    el('div', { className: 'head' }, el('div', { className: 'row' }, el('div', {}, el('h1', { textContent: s ? (lang === 'ar' ? s.name_ar : s.name_en) : doc.sender ?? doc.file_name }), el('p', { className: 'soft small' }, when(doc.created_at), ' ', el('bdi', { textContent: doc.sender ?? t('byHand') }))),
      el('a', { href: `api/documents/${doc.id}/file`, textContent: t('original') }))),
    status && el('ul', { className: 'why calm' }, el('li', { className: 'calm' }, el('b', { textContent: status }), doc.reason ? el('span', { textContent: doc.reason }) : null,
      doc.sheet && el('span', { className: 'small soft', textContent: doc.sheet.sent_at ? t('inSheet')(doc.sheet.row_no) : t('sheetWaits') }))),
    doc.same_as && el('p', {}, t('sameAs'), ' ', link(doc.same_as)), doc.replaces && el('p', {}, t('replaces'), ' ', link(doc.replaces)), doc.replaced_by && el('p', {}, t('replacedBy'), ' ', link(doc.replaced_by)),
    doc.findings.length && ['needs_person', 'approved', 'returned', 'rejected'].includes(doc.status) ? el('ul', { className: doc.status === 'needs_person' ? 'why' : 'why calm' }, doc.findings.map((f) => el('li', { className: /limit/.test(f.code) || doc.status !== 'needs_person' ? 'calm' : '' }, el('b', { textContent: FINDING[f.code][i()] }), el('span', { textContent: sentence(f, doc, lang, money, count) }), f.of ? [' ', link(f.of)] : null))) : null,
    decisions(),
    hasFacts && el('dl', { className: 'facts' }, ['number', 'date', 'order', 'tax_no', 'iban'].map((f) => fact(FIELD[f][i()], value(f)))),
    (doc.lines.length || (hasFacts && canEdit() && !doc.findings.some((f) => f.code === 'not_invoice'))) && table(),
    canEdit() && !doc.findings.some((f) => f.code === 'not_invoice') && el('p', {}, el('button', { className: 'link', textContent: t('addLine'), onclick: () => { doc.lines.push({ item: { value: null, words: [] }, quantity: { value: null, words: [] }, price: { value: null, words: [] }, amount: { value: null, words: [] } }); drawSheet(); startPick('item', doc.lines.length - 1) } })),
    ...doc.mails.map((m) => el('details', {}, el('summary', { textContent: `${t('letter')}: ${m.subject}${m.sent_at ? '' : ` (${t('onItsWay')})`}` }), el('p', { className: 'letter', dir: 'auto', textContent: m.body }))),
    el('details', {}, el('summary', { textContent: t('history') }), el('ol', { className: 'trail' }, doc.events.map((e) => el('li', {}, el('time', { textContent: when(e.at) }), EVENT[e.what]?.(e.detail, lang) ?? e.what, e.name ? ` (${e.name})` : '')))),
  ].filter(Boolean))
}

// ---- report ----
$('week').onclick = async () => {
  const r = await api('api/report'), box = $('box')
  const rows = [['received', r.received], ['auto', r.auto], ['person', r.person], ['returnedN', r.returned], ['waiting', r.waiting], ['approvedSum', money(r.approved_egp)], ['waitingSum', money(r.waiting_egp)], ['aboveSum', money(r.above_egp)]]
  const send = el('button', { className: 'main', textContent: t('sendReport') })
  send.onclick = () => { box.close(); act(send, () => api('api/report', {}), t('reportSent')) }
  box.replaceChildren(el('h2', { textContent: t('week') }), el('p', { className: 'soft', textContent: t('weekText')(r.week) }), el('table', {}, el('tbody', {}, rows.map(([k, v]) => el('tr', {}, el('td', { textContent: t(k) }), el('td', { className: 'n' }, num(String(v))))))),
    Object.keys(r.kinds).length ? el('p', {}, el('b', { textContent: t('found') }), ' ', Object.entries(r.kinds).map(([k, n]) => `${FINDING[k][i()]} (${n})`).join(lang === 'ar' ? '، ' : ', ')) : null,
    el('div', { className: 'row', style: 'margin-top:18px' }, send, el('button', { textContent: t('close'), onclick: () => box.close() })))
  box.showModal()
}

// ---- everything together ----
async function refresh(force = false) {
  if (!me) return
  const id = Number(location.hash.slice(1)) || null
  try {
    const data = id ? await api(`api/documents/${id}`) : await api('api/documents'), now = lang + id + JSON.stringify(data)
    if (!force && (now === last || pick || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName))) return
    const turned = last.slice(0, 8) !== now.slice(0, 8)
    last = now
    $('list').hidden = !!id; $('invoice').hidden = !id
    if (id) { const fresh = doc?.id !== id || !doc.pages.length; doc = data; pick = null; drawPaper(); drawSheet(); if (fresh) { $('sheet').scrollTop = $('paper').scrollTop = 0 } } else { doc = null; drawList(data) }
    if (turned && force) scrollTo(0, 0)
  } catch (e) { if (e.status === 404) location.hash = ''; else if (e.status !== 401 && force) toast(t('failed')) }
}
function show() {
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; document.title = t('name')
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t)
  $('lang').textContent = lang === 'ar' ? 'English' : 'العربية'
  $('door').hidden = !!me; $('out').hidden = $('week').hidden = !me
  $('who').textContent = me ? `${me.name}، ${t(me.role)}`.replace('،', lang === 'ar' ? '،' : ',') : ''
  if (!me) { $('list').hidden = $('invoice').hidden = true; if ($('box').open) $('box').close() }
  refresh(true)
}
$('lang').onclick = () => { lang = lang === 'ar' ? 'en' : 'ar'; store.set(lang); show() }
$('out').onclick = async () => { await api('api/logout', {}); me = null; location.hash = ''; show() }
$('door').firstChild.onsubmit = async (e) => {
  e.preventDefault()
  $('wrong').textContent = ''
  try { await api('api/login', { login: $('login').value.trim(), password: $('password').value }); $('password').value = ''; me = await api('api/me'); show() } catch (x) { $('wrong').textContent = x.status === 401 ? t('wrong') : x.status === 429 ? t('slow') : t('failed') }
}
addEventListener('hashchange', () => { pick = null; if ($('box').open) $('box').close(); refresh(true) })
addEventListener('keydown', (e) => e.key === 'Escape' && pick && stopPick())
me = await api('api/me').catch(() => null)
show()
setInterval(() => document.hidden || refresh(), 2500)

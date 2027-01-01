import { clock, clockSeconds, dayName, dayTime, lang, setLang, span, t } from './words.js'

const $ = (id) => document.getElementById(id)
/** h('li.name', {onclick}, child, …). Text is always set as text, never as HTML. */
function h(what, ...rest) {
  const [tag, ...cls] = what.split('.')
  const el = document.createElement(tag || 'div')
  if (cls.length) el.className = cls.join(' ')
  if (rest[0] && rest[0].constructor === Object) for (const [k, v] of Object.entries(rest.shift())) k.startsWith('on') ? (el[k] = v) : k === 'style' ? Object.assign(el.style, v) : v !== null && v !== undefined && v !== false && el.setAttribute(k, v === true ? '' : v)
  el.append(...rest.flat().filter((x) => x !== null && x !== undefined && x !== false && x !== ''))
  return el
}
const named = (o, key = 'name') => o[`${key}_${lang}`]
const tel = (p) => h('a.phone', { href: `tel:${p}` }, p)

class Failed extends Error { constructor(status, text) { super(text); this.status = status } }
async function call(path, method = 'GET', body) {
  const r = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) })
  const j = await r.json().catch(() => ({}))
  if (r.status === 401) show(null)
  if (!r.ok) throw new Failed(r.status, typeof j.detail === 'string' ? j.detail : t('wrong'))
  return j
}

const HOUR = 108 // pixels
let me, date, tab = 'day', picked = null, doctor = 0, drawn = '', skew = 0
const now = () => Date.now() + skew

function ask(title, text, yes) {
  const d = $('ask')
  d.querySelector('h2').textContent = title
  d.querySelector('p').textContent = text
  d.querySelector('.main').textContent = yes
  d.returnValue = ''
  d.showModal()
  return new Promise((done) => d.addEventListener('close', () => done(d.returnValue === 'yes'), { once: true }))
}

// ---- the day ----
const minutes = (iso) => { const [a, b] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso)).split(':'); return a * 60 + +b }

function slot(item, from, free) {
  const [a, b] = [minutes(item.starts), minutes(item.ends) || 1440]
  const key = free ? `o${item.id}` : `a${item.id}`
  const text = free
    ? [h('b', t('free')), h('small', item.status === 'unfilled' ? t('unfilled') : item.thinking ? t('open', item.thinking) : t('preparing'))]
    : [h('b', item.patient), h('small', `${clock(item.starts)} ${named(item)}`)]
  return h(`button.slot${free ? '.free' : ''}${item.status === 'unfilled' ? '.stuck' : ''}${item.opening_id ? '.won' : ''}${b - a < 25 ? '.tight' : ''}`, {
    style: { top: `${((a - from) / 60) * HOUR + 1}px`, height: `${((Math.max(b, a + 12) - a) / 60) * HOUR - 3}px` },
    'aria-pressed': String(picked?.key === key || (!!item.opening_id && picked?.key === `o${item.opening_id}`)), 'data-key': key,
    onclick: () => { picked = free || item.opening_id ? { key: `o${free ? item.id : item.opening_id}`, opening: free ? item.id : item.opening_id, item: free ? null : item } : { key, item }; drawn = ''; refresh() },
  }, text)
}

function drawDay(d) {
  const all = [...d.appointments, ...d.openings]
  const from = Math.floor(Math.min(600, ...all.map((x) => minutes(x.starts))) / 60) * 60
  const to = Math.ceil(Math.max(900, ...all.map((x) => minutes(x.ends) || 1440)) / 60) * 60
  // Doctors without anything on this day are left out, unless nobody has anything.
  const busy = d.clinicians.filter((c) => all.some((x) => x.clinician_id === c.id))
  const doctors = busy.length ? busy : d.clinicians.slice(0, 3)
  doctor = Math.min(doctor, doctors.length - 1)
  const grid = $('grid')
  grid.style.setProperty('--n', doctors.length)
  grid.style.setProperty('--hour', `${HOUR}px`)
  grid.style.setProperty('--h', `${((to - from) / 60) * HOUR}px`)
  const focus = document.activeElement?.dataset?.key
  grid.replaceChildren(
    h('div.head'), ...doctors.map((c) => h('div.head', named(c))),
    h('div.hours', Array.from({ length: (to - from) / 60 }, (_, i) => h('span', { style: { top: `${i * HOUR + (i ? 0 : 9)}px` } }, String(((from / 60 + i + 11) % 12) + 1)))),
    ...doctors.map((c, i) => h(`div.col${i === doctor ? '.on' : ''}`, d.openings.filter((o) => o.clinician_id === c.id).map((o) => slot(o, from, true)), d.appointments.filter((a) => a.clinician_id === c.id).map((a) => slot(a, from, false)))),
  )
  if (focus) grid.querySelector(`[data-key="${focus}"]`)?.focus()
  $('doctors').replaceChildren(...doctors.map((c, i) => h('button', { role: 'tab', 'aria-selected': String(i === doctor), onclick: () => { doctor = i; drawn = ''; refresh() } }, named(c))))
  $('date').textContent = dayName(`${date}T12:00:00Z`)
}

const act = (path, method, body) => async () => { try { await call(path, method, body) } catch (e) { if (e.status !== 401) await ask(e.message, '', 'OK') } drawn = ''; refresh() }

function alerts(d) {
  if (!d.alerts.length) return null
  return h('section', h('h3', `${t('needs')} (${d.alerts.length})`), d.alerts.slice(0, 6).map((a) => h(`div.alert${a.kind === 'medical' ? '.medical' : ''}`,
    h('strong', t(`a_${a.kind}`, a.kind === 'unfilled' ? dayTime(a.starts) : a.patient)),
    a.detail && a.kind !== 'unfilled' && h('q', { dir: 'auto' }, a.detail), a.phone && tel(a.phone),
    h('div.acts', a.opening_id && h('button', { onclick: () => { date = new Date(a.starts).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }); picked = { key: `o${a.opening_id}`, opening: a.opening_id }; drawn = ''; refresh() } }, t('show')), h('button', { onclick: act(`/api/alerts/${a.id}/done`, 'POST') }, t('done'))))))
}

const reason = ([kind, v]) => kind === 'waited' ? t('waited', span(Math.max(v, 1) * 1440)) : kind === 'moves_up' ? t('moves_up', dayTime(v)) : t(kind)

function openingPanel(o) {
  const live = o.offers.filter((f) => ['queued', 'sent'].includes(f.status))
  const ends = Math.max(0, ...live.map((f) => Date.parse(f.expires_at ?? 0) || 0))
  const rounds = [...new Set(o.offers.map((f) => f.round))].reverse()
  const title = o.status === 'filled' ? t('title_filled', o.winner) : t(`title_${o.status}`)
  return h('section',
    h('h2', title), h('p.soft', `${named(o)}، ${dayTime(o.starts)}`.replace('،', lang === 'ar' ? '،' : ',')),
    o.status === 'unfilled' && h('p', { style: { marginTop: '8px' } }, t(o.reason)),
    rounds.map((r) => {
      const inRound = o.offers.filter((f) => f.round === r), current = ends > 0 && inRound.some((f) => live.includes(f))
      return h('div.round', h('h3', t('round', r), current && h('span', { 'data-ends': ends }, '')), current && h('div.time', h('i', { 'data-bar': ends, 'data-all': inRound[0].window_seconds * 1000 })),
        h('ul', inRound.map((f) => h(`li.${f.status}`, h('strong', f.patient), h('span', t(f.status)), h('small', f.because.map(reason).join(lang === 'ar' ? '، ' : ', '))))))
    }),
    ['open', 'unfilled'].includes(o.status) && h('div.acts', h('button', { onclick: act(`/api/openings/${o.id}/close`, 'POST') }, t('close'))),
    o.could_call.length > 0 && h('details', { open: o.status === 'unfilled', style: { marginTop: '18px' } }, h('summary', t('call')), h('ul.call', o.could_call.slice(0, 8).map((p) => h('li', h('span', p.patient), tel(p.phone), h('button', { onclick: async () => { if (await ask(t('book_ask', p.patient), t('book_text'), t('book'))) act(`/api/openings/${o.id}/give`, 'POST', { waiting_id: p.waiting_id })() } }, t('book')))))),
    h('details', { open: o.status === 'filled', style: { marginTop: '18px' } }, h('summary', t('happened')), h('ol.log', o.events.map((e) => h('li', h('time', clockSeconds(e.at)), t(`e_${e.what}`, e.patient))))),
  )
}

function appointmentPanel(a) {
  return h('section', h('h2', a.patient), h('p.soft', `${dayTime(a.starts)}`), h('p', named(a)), tel(a.phone),
    h('div.acts', h('button.main', { onclick: async () => {
      if (!(await ask(t('cancel_ask', a.patient), t('cancel_text'), t('cancel')))) return
      try { const r = await call(`/api/appointments/${a.id}/cancel`, 'POST'); picked = r.opening ? { key: `o${r.opening}`, opening: r.opening } : null } catch { picked = null }
      drawn = ''
      refresh()
    } }, t('cancel'))))
}

function tick() {
  for (const el of document.querySelectorAll('[data-ends]')) { const s = Math.max(0, Math.round((el.dataset.ends - now()) / 1000)); el.textContent = t('left', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`) }
  for (const el of document.querySelectorAll('[data-bar]')) el.style.width = `${Math.min(100, Math.max(0, ((el.dataset.bar - now()) / el.dataset.all) * 100))}%`
}

// ---- the list ----
let form
function drawList(d) {
  $('people').replaceChildren(...d.waiting.map((w) => h('li',
    h('div', h('strong', w.patient), h('br'), tel(w.phone)),
    h('div', w.urgent && h('span.urgent', t('urgent'), h('br')), named(w), lang === 'ar' ? '، ' : ', ', w.doctor_ar ? named(w, 'doctor') : t('any_doctor'),
      h('div.soft', [t('waited', span(Math.max(1440, (now() - Date.parse(w.created_at)) / 60000))), wish(w), w.notice_minutes > 120 && t('needs_notice', span(w.notice_minutes)), w.has_appointment && t('has', dayTime(w.has_appointment)), w.offers > 0 && t('offers', w.offers)].filter(Boolean).join(lang === 'ar' ? '، ' : ', '))),
    h('button.link', { onclick: async () => { if (await ask(t('remove_ask', w.patient), t('remove_text'), t('remove'))) act(`/api/waiting/${w.id}`, 'DELETE')() } }, t('remove')))))
  if (form === lang) return // never redraw a form that someone is filling in
  form = lang
  const field = (key, el) => h('label', t(key), el)
  const options = (xs, name = 'name') => xs.map((x) => h('option', { value: x.id }, named(x, name)))
  $('add').replaceChildren(h('h2', t('add')), field('your_name', h('input', { name: 'name', required: true, maxlength: 80 })), field('phone', h('input', { name: 'phone', required: true, inputmode: 'tel', dir: 'ltr', placeholder: '01012345678' })),
    field('service', h('select', { name: 'service_id' }, options(d.services.slice(0, 3)))), field('doctor', h('select', { name: 'clinician_id' }, h('option', { value: '' }, t('any_doctor')), options(d.clinicians.slice(0, 3)))),
    h('div.two', field('from', h('input', { name: 'from_time', type: 'time', value: '09:00' })), field('to', h('input', { name: 'to_time', type: 'time', value: '17:00' }))),
    h('div.two', field('notice', h('select', { name: 'notice_minutes' }, [30, 60, 180, 1440].map((m) => h('option', { value: m, selected: m === 60 }, span(m))))), field('language', h('select', { name: 'language' }, h('option', { value: 'ar' }, 'العربية'), h('option', { value: 'en' }, 'English')))),
    h('label.check', h('input', { name: 'urgent', type: 'checkbox' }), h('span', t('urgent_label'))), h('label.check', h('input', { name: 'agreed', type: 'checkbox', required: true }), h('span', t('agreed'))),
    h('p', { role: 'alert' }), h('button.main', t('add')))
  $('add').querySelector('label').firstChild.textContent = lang === 'ar' ? 'اسم المريض' : 'Patient’s name'
}
const wish = (w) => { const a = w.from_time > '00:00:00', b = w.to_time < '23:59:00'; return a && b ? t('between', hour(w.from_time), hour(w.to_time)) : a ? t('after', hour(w.from_time)) : b && t('before', hour(w.to_time)) }
const hour = (s) => { const [a, b] = s.split(':').map(Number); return clock(Date.UTC(2027, 0, 5, a - 2, b)) }
$('add').onsubmit = async (e) => {
  e.preventDefault()
  const f = e.target, v = Object.fromEntries(new FormData(f)), note = f.querySelector('[role=alert]')
  try {
    await call('/api/waiting', 'POST', { ...v, service_id: +v.service_id, clinician_id: v.clinician_id ? +v.clinician_id : null, notice_minutes: +v.notice_minutes, urgent: f.urgent.checked, agreed: f.agreed.checked })
    f.reset()
    note.textContent = t('added', v.name)
  } catch (x) { note.textContent = x.message }
  drawn = ''
  refresh()
}

// ---- keeping up ----
let busy = false, again = false
async function refresh() {
  if (!me || $('ask').open) return
  if (busy) return void (again = true)
  busy = true
  try {
    const d = await call(tab === 'day' ? `/api/day?date=${date}` : '/api/waiting')
    const o = tab === 'day' && picked?.opening ? await call(`/api/openings/${picked.opening}`).catch(() => null) : null
    skew = Date.parse(d.now) - Date.now()
    const state = JSON.stringify([tab, date, picked, doctor, lang, { ...d, now: 0 }, { ...o, now: 0 }])
    if (state !== drawn) {
      drawn = state
      const open = [...$('side').querySelectorAll('details')].map((x) => x.open), same = $('side').dataset.key === `${picked?.key}${o?.status}`
      if (tab === 'list') drawList(d)
      else {
        drawDay(d)
        const current = picked?.item && !o ? d.appointments.find((a) => a.id === picked.item.id) : null
        $('side').replaceChildren(...[o ? openingPanel(o) : current ? appointmentPanel(current) : h('p.soft', d.appointments.length ? t('pick') : t('nothing')), alerts(d)].filter(Boolean))
        $('side').dataset.key = `${picked?.key}${o?.status}`
        if (same) $('side').querySelectorAll('details').forEach((x, i) => { x.open = open[i] ?? x.open })
      }
      tick()
    }
    $('offline').hidden = true
  } catch (e) { if (e.status !== 401) $('offline').hidden = false }
  busy = false
  if (again) { again = false; refresh() }
}

function translate() {
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  document.title = t('name')
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t)
  for (const el of document.querySelectorAll('[data-lang]')) { el.textContent = t('other'); el.lang = lang === 'ar' ? 'en' : 'ar' }
  if (!me) return
  $('clinic').textContent = me.clinic[lang]
  $('reader').textContent = me.reader === 'offline-rules' ? t('no_ai') : t('ai', me.reader)
  $('me').textContent = me.name
  for (const k of ['day', 'list']) { $(k).hidden = tab !== k; tab === k ? $(`tab-${k}`).setAttribute('aria-current', 'page') : $(`tab-${k}`).removeAttribute('aria-current') }
}
function show(who) { me = who; $('login').hidden = !!who; $('office').hidden = !who; translate(); refresh() }
async function start() {
  const m = await call('/api/me')
  // The next working day, where the demo has its appointments.
  const d = new Date(`${m.today}T12:00:00Z`)
  if (m.demo) do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 5)
  date ??= d.toISOString().slice(0, 10)
  show(m.name ? m : null)
}
$('login').onsubmit = async (e) => {
  e.preventDefault()
  $('login-error').textContent = ''
  try { await call('/api/login', 'POST', Object.fromEntries(new FormData(e.target))); e.target.reset(); await start() } catch (x) { $('login-error').textContent = x.message }
}
$('out').onclick = async () => { await call('/api/logout', 'POST'); show(null) }
for (const b of document.querySelectorAll('[data-lang]')) b.onclick = () => { setLang(lang === 'ar' ? 'en' : 'ar'); drawn = ''; translate(); refresh() }
for (const k of ['day', 'list']) $(`tab-${k}`).onclick = () => { tab = k; translate(); drawn = ''; refresh() }
const arrow = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 2.5 5 8l5.5 5.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
$('prev').innerHTML = arrow; $('next').innerHTML = arrow.replace('10.5 2.5 5 8l5.5 5.5', '5.5 2.5 11 8l-5.5 5.5')
const move = (n) => () => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); date = d.toISOString().slice(0, 10); picked = null; refresh() }
$('prev').onclick = move(-1); $('next').onclick = move(1)
translate()
start().catch(() => { $('login').hidden = false })
setInterval(refresh, 1000)
setInterval(tick, 500)

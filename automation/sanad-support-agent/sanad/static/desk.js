import { $, ACTION, aboutAction, api, el, money, once, pick, switchLanguage, time, language } from './shared.js'

const W = {
  ...ACTION,
  desk: ['مكتب سند', 'Sanad desk'], out: ['خروج', 'Sign out'], enter: ['دخول الفريق', 'Team sign-in'], login: ['اسم الدخول', 'Login'], password: ['كلمة السر', 'Password'], open: ['دخول', 'Sign in'], wrong_login: ['اسم الدخول أو كلمة السر غلط.', 'Wrong login or password.'],
  choose: ['اختار محادثة من القائمة.', 'Choose a chat from the list.'], decisions: ['محتاجة قرار', 'To decide'], none: ['مفيش حاجة محتاجة قرار دلوقتي.', 'Nothing to decide right now.'],
  yours: ['محادثات مع الفريق', 'Chats with the team'], sanads: ['محادثات مع سند', 'Chats with Sanad'], closed: ['اتقفلت', 'Closed'],
  yes: ['وافق', 'Approve'], no: ['ارفض', 'Decline'], note: ['السبب للعميل (اختياري)', 'Reason for the customer (optional)'], lead_only: ['القرار ده لقائد الفريق', 'Only the team lead can decide this'], see: ['المحادثة', 'Open chat'],
  large_amount: ['المبلغ أكبر من 500 جنيه', 'More than 500 EGP'], recent_refund: ['اترد له مبلغ خلال آخر 30 يوم', 'Another refund in the last 30 days'], many_requests: ['طلبات كتير النهارده', 'Many requests today'], return_first: ['المنتج لازم يرجع المخزن الأول', 'The item has to come back first'],
  asked_for_person: ['طلب يكلم موظف', 'Asked for a person'], complaint: ['شكوى', 'Complaint'], danger: ['خطر: ريحة حريق أو شرار', 'Danger: burning smell or sparks'], warranty: ['ضمان', 'Warranty'], cannot_help: ['سند مالقاش إجابة', 'Sanad found no answer'],
  limit: ['وصل للحد المسموح', 'Reached a limit'], unsafe_answer: ['الرد ماعداش المراجعة', 'The answer failed the check'], system_down: ['النظام أو الموديل مش بيرد', 'A system or the model is down'], action_failed: ['التنفيذ فشل', 'An action failed'], taken_over: ['زميل استلم', 'Taken over'],
  reply: ['رد', 'Reply'], reply_hint: ['ردك هيوصل للعميل باسمك', 'The customer sees your answer with your name'], take: ['الرد هنا بيوقف سند ويسلمك المحادثة', 'Answering here stops Sanad and gives you the chat'], back: ['رجّعها لسند', 'Give back to Sanad'], close: ['اقفل المحادثة', 'Close chat'], action_open: ['فيه طلب لسه بيتنفذ في المحادثة دي.', 'A request in this chat is still open.'],
  record: ['خطوات سند', 'What Sanad did'], ticket: ['تذكرة', 'Ticket'], words: ['توكن', 'tokens'], details: ['تفاصيل', 'Details'],
  customer: ['العميل', 'Customer'], sanad: ['سند', 'Sanad'], today: ['النهارده: {c} محادثة، {h} راحت لزميل، {r} رد اتمنع قبل ما يوصل', 'Today: {c} chats, {h} passed to a colleague, {r} answers stopped'],
  search_help: ['بحث في صفحات المساعدة', 'Searched the help pages'], list_orders: ['شاف طلبات العميل', 'Looked at the orders'], get_order: ['فتح طلب', 'Opened an order'],
  'asked for tools': ['الموديل طلب أداة', 'Model asked for a tool'], answered: ['الموديل كتب رد', 'Model wrote an answer'], passed: ['المراجعة: الرد سليم', 'Check: answer is fine'], refused_answer: ['المراجعة: الرد اتمنع', 'Check: answer stopped'],
  deny: ['القواعد: لأ', 'Rules: no'], confirm: ['القواعد: يكفي تأكيد العميل', 'Rules: the customer’s yes is enough'], approve: ['القواعد: محتاج زميل', 'Rules: needs a colleague'],
  confirmed: ['العميل أكد', 'Customer confirmed'], 'said no': ['العميل رفض', 'Customer said no'], approved: ['زميل وافق', 'A colleague approved'], declined: ['زميل رفض', 'A colleague declined'], handover: ['اتحولت لزميل', 'Passed to a colleague'], problem: ['مشكلة', 'Problem'],
  'gave the chat back': ['زميل رجعها لسند', 'Given back to Sanad'], 'closed the chat': ['زميل قفلها', 'Closed by a colleague'], tool_refused: ['طلب أداة غلط', 'Asked for a tool wrongly'], error: ['حصل خطأ. جرب تاني.', 'Something went wrong. Please try again.'], already_decided: ['حد سبقك وقرر.', 'Someone else decided already.'],
}
const t = pick(W)
let open = null, timer, lastDesk, lastChat

const tell = (e) => { const p = el('p', { className: 'error', role: 'alert' }, t(W[e.message] ? e.message : 'error')); $('chat').append(p); setTimeout(() => p.remove(), 5000) }
async function act(path, body = {}) { try { await api(path, body) } catch (e) { tell(e) } await refresh() }

const ask = (a) => {
  const why = el('input', { placeholder: t('note'), ariaLabel: t('note'), maxLength: 300 })
  return el('div', { className: 'ask' }, el('div', { className: 'row' }, el('b', {}, a.name), el('span', { className: 'gap' }), a.amount && el('b', {}, money(a.amount))), el('div', {}, t(a.tool)), aboutAction(a), el('p', { className: 'why' }, t(a.why)),
    a.mine ? [why, el('div', { className: 'row' }, el('button', { className: 'decide', onclick: () => act(`api/desk/actions/${a.id}`, { yes: true }) }, t('yes')), el('button', { onclick: () => act(`api/desk/actions/${a.id}`, { yes: false, note: why.value }) }, t('no')), el('button', { className: 'link', onclick: () => go(a.chat_id) }, t('see')))]
      : [el('p', { className: 'small soft' }, t('lead_only')), el('button', { className: 'link', onclick: () => go(a.chat_id) }, t('see'))])
}
const chatButton = (c) => el('button', { className: 'pick', ariaCurrent: String(c.id === open), onclick: () => go(c.id) },
  el('b', { className: c.handled_by === 'person' && c.unanswered ? 'dot' : '' }, c.name), ' ', el('bdi', { className: 'small soft' }, time(c.touched_at)), c.reason && c.handled_by === 'person' && el('span', { className: 'small', style: 'display:block' }, t(c.reason)), el('span', { className: 'last small soft', dir: 'auto' }, c.last ?? ''))
const part = (title, rows) => rows.length ? [el('h2', {}, t(title)), ...rows] : []
const drawList = once(({ d }) => {
  const by = (k) => d.chats.filter((c) => c.handled_by === k).map(chatButton)
  $('list').replaceChildren(el('h2', {}, t('decisions')), ...(d.waiting.length ? d.waiting.map(ask) : [el('p', { className: 'soft small', style: 'margin:0 6px' }, t('none'))]), ...part('yours', by('person')), ...part('sanads', by('sanad')), ...part('closed', by('closed').slice(0, 10)))
  $('me').textContent = d.me.name
  $('today').textContent = t('today').replace('{c}', d.today.chats).replace('{h}', d.today.handed).replace('{r}', d.today.refused)
})
const drawTalk = once((c) => $('talk') && ($('talk').replaceChildren(...c.messages.map((m) => m.action
  ? el('div', { className: 'card' }, el('b', {}, t(m.action.tool)), aboutAction(m.action), m.action.amount && el('div', {}, money(m.action.amount)), el('p', { className: 'small soft' }, t(m.action.status)))
  : el('div', { style: m.sender === 'customer' ? 'align-self:flex-end' : '' }, m.sender === 'person' && el('p', { className: 'who' }, m.staff), el('div', { className: `say from-${m.sender}`, dir: 'auto' }, m.body), m.sources.map((s) => el('p', { className: 'small soft' }, s.title))))), $('chat').scrollTop = 1e6))
const drawFrame = once(({ id, name, handled_by, reason, ticket }) => {
  const text = el('textarea', { rows: 2, maxLength: 1500, placeholder: t('reply_hint'), ariaLabel: t('reply') })
  $('chat').replaceChildren(el('div', { className: 'row' }, el('h2', {}, name), reason && el('span', { className: 'small' }, t(reason)), ticket && el('span', { className: 'small soft' }, `${t('ticket')} ${ticket}`), el('span', { className: 'gap' }),
    handled_by === 'person' && el('button', { onclick: () => act(`api/desk/chats/${id}/give-back`) }, t('back')), handled_by !== 'closed' && el('button', { className: 'link', onclick: () => act(`api/desk/chats/${id}/close`) }, t('close'))),
    el('div', { className: 'talk', id: 'talk' }),
    handled_by === 'closed' ? '' : el('form', { onsubmit: async (e) => { e.preventDefault(); const v = text.value.trim(); if (v) { text.value = ''; await act(`api/desk/chats/${id}/reply`, { text: v }) } } }, el('label', {}, text), el('button', { className: 'main' }, t('reply'))), ...(handled_by === 'sanad' ? [el('p', { className: 'small soft' }, t('take'))] : []))
  redraw.talk = true
})
const redraw = { talk: false }
const title = (s) => s.kind === 'policy' ? [t(s.name), `${t(s.detail.decision)}${W[s.detail.why] ? `، ${t(s.detail.why)}` : ''}`] : s.kind === 'check' ? [t(s.name === 'passed' ? 'passed' : 'refused_answer')] : s.kind === 'tool' && s.detail.refused ? [t('tool_refused'), s.name] : s.kind === 'handover' ? [t('handover'), t(s.name)] : s.kind === 'problem' ? [t('problem'), s.name] : s.kind === 'action' ? [s.name.split(': ').map(t).join(': ')] : [t(s.name)]
const tone = (s) => ({ customer: 'person', colleague: 'person', handover: 'person', problem: 'bad' })[s.kind] ?? (s.kind === 'check' ? (s.name === 'passed' ? 'good' : 'bad') : s.kind === 'policy' && s.detail.decision === 'deny' ? 'bad' : s.name.endsWith(': done') ? 'good' : '')
const drawSteps = once((steps) => ($('record').replaceChildren(el('h2', {}, t('record')), el('ul', {}, steps.map((s) => el('li', {}, el('div', { className: 'row', style: 'gap:8px' }, el('b', { className: tone(s) }, title(s)[0]), el('span', { className: 'gap' }), el('span', { className: 'small soft' }, time(s.at))),
  title(s)[1] && el('div', { className: 'small' }, title(s)[1]), s.tokens > 0 && el('div', { className: 'small soft' }, `${s.tokens} ${t('words')}، ${(s.ms / 1000).toFixed(1)}s`.replace('،', language() === 'ar' ? '،' : ',')),
  Object.keys(s.detail).length > 0 && el('details', {}, el('summary', {}, t('details')), el('pre', { dir: 'ltr' }, JSON.stringify(s.detail, null, 1))))))), $('record').scrollTop = 1e6))

function drawChat(c) {
  const { messages, steps, tokens, ...frame } = c
  drawFrame(frame)
  if (redraw.talk) { redraw.talk = false; drawTalk({ messages: [] }) }
  drawTalk({ messages }); drawSteps(steps)
}
async function go(id) { open = id; await refresh() }
async function refresh() {
  clearTimeout(timer)
  try {
    const d = await api('api/desk')
    lastDesk = d
    show(true)
    const typing = document.activeElement
    if (!(typing?.matches?.('.ask input') && typing.value)) drawList({ d, open }) // don't take a half-written reason away
    if (open) { lastChat = await api(`api/desk/chats/${open}`); drawChat(lastChat) }
  } catch (e) { if (e.status === 401) return show(false) }
  clearTimeout(timer); timer = setTimeout(refresh, document.hidden ? 8000 : 2000)
}
function show(inside) { $('room').hidden = !inside; $('door').hidden = inside; $('out').hidden = !inside; if (!inside) { $('today').textContent = ''; $('me').textContent = '' } }
$('enter').onsubmit = async (e) => { e.preventDefault(); try { await api('api/desk/login', { login: $('login').value.trim(), password: $('password').value }); $('password').value = ''; $('wrong').textContent = ''; refresh() } catch (x) { $('wrong').textContent = t(W[x.message] ? x.message : 'error') } }
$('out').onclick = async () => { await api('api/logout', {}); open = null; $('chat').replaceChildren(el('p', { className: 'soft' }, t('choose'))); $('record').replaceChildren(); clearTimeout(timer); show(false) }
switchLanguage(t, () => { document.title = t('desk'); if (lastDesk) drawList({ d: lastDesk, open }); if (lastChat && open) drawChat(lastChat) })
refresh()

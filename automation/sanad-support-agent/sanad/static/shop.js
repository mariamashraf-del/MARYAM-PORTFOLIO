import { $, ACTION, aboutAction, api, day, el, item, language, money, once, pick, switchLanguage } from './shared.js'

const W = {
  ...ACTION,
  shop: ['سراج', 'Seraj'], out: ['خروج', 'Sign out'], enter: ['ادخل برقم موبايلك', 'Sign in with your phone number'],
  enter_why: ['علشان نشوف طلباتك إنت بس.', 'So that we only look at your own orders.'], phone: ['رقم الموبايل', 'Phone number'], send_code: ['ابعت الكود', 'Send the code'],
  code_sent: ['لو الرقم مسجل عندنا، هيوصلك كود من 6 أرقام', 'If we know this number, a 6-digit code is on its way'], code: ['الكود', 'Code'], open: ['دخول', 'Sign in'], other_phone: ['رقم تاني', 'Another number'],
  demo: ['نسخة تجريبية: الأرقام والأكواد في صفحة الأنظمة المحاكية على localhost:8301', 'Demo: numbers and codes are on the page with the simulated systems, localhost:8301'],
  orders: ['طلباتك', 'Your orders'], person: ['كلم موظف', 'Talk to a person'], send: ['إرسال', 'Send'], hint: ['اكتب سؤالك هنا', 'Write your question here'],
  with_sanad: ['سند، مساعد سراج الآلي', 'Sanad, Seraj’s automatic assistant'], with_person: ['زميل من فريق سراج', 'A colleague from Seraj'],
  about_sanad: ['بيرد من صفحات المساعدة وطلباتك، ومابينفذش حاجة من غير تأكيدك.', 'Answers from our help pages and your orders. Does nothing without your confirmation.'],
  about_person: ['الرد هيوصلك هنا.', 'You’ll get the answer here.'], stand_in: ['نسخة تجريبية من غير AI: الردود من قواعد ثابتة.', 'Demo without AI: answers come from fixed rules.'],
  hello: ['محتاج مساعدة في إيه؟', 'What can we help you with?'], thinking: ['سند بيدور على الإجابة…', 'Sanad is looking it up…'], source: ['المصدر', 'Source'],
  yes_refund_item: ['أيوه، رجّعوا {m}', 'Yes, refund {m}'], yes_cancel_order: ['أيوه، الغوا الطلب', 'Yes, cancel the order'], yes_change_address: ['أيوه، غيّروا العنوان', 'Yes, change the address'], no: ['لأ، سيبوه', 'No, leave it'],
  then_person: ['بعد تأكيدك، زميل هيراجع الطلب ويرد خلال يوم عمل.', 'After you confirm, a colleague checks it and answers within one working day.'],
  preparing: ['بيتجهز', 'Being prepared'], shipped: ['مع شركة الشحن', 'With the courier'], delivered: ['اتسلّم {d}', 'Delivered {d}'], cancelled: ['ملغي', 'Cancelled'], refunded: ['رجع {m}', '{m} refunded'],
  wrong_code: ['الكود غلط أو مدته خلصت.', 'The code is wrong or has expired.'], too_many: ['محاولات كتير. جرب بعد شوية.', 'Too many tries. Please wait a little.'], not_open: ['الطلب ده مابقاش مفتوح.', 'This request is no longer open.'],
  shop_down: ['نظام الطلبات مش متاح دلوقتي. جرب بعد شوية.', 'The order system is not available right now. Please try again shortly.'], error: ['حصل خطأ. جرب تاني.', 'Something went wrong. Please try again.'],
}
const t = pick(W)
const ASK = [['فين طلبي؟', 'Where is my order?'], ['منتج وصلني مكسور وعايز فلوسي', 'Something arrived broken and I want my money back'], ['أقدر أرجع المنتج خلال كام يوم؟', 'How many days do I have to return something?']]
let timer, last, orders = []

const fail = (e, where = 'problem') => { if (e.status === 401 && where === 'problem') return show(false); $(where).textContent = W[e.message] ? t(e.message) : t('error') }
function show(inside) { $('home').hidden = !inside; $('door').hidden = inside; $('out').hidden = !inside; clearTimeout(timer); if (inside) { refresh(); loadOrders() } }

async function send(text) {
  $('problem').textContent = ''
  try { await api('api/chat', { text }); $('text').value = ''; await refresh() } catch (e) { fail(e) }
}
async function answer(id, yes) {
  try { await api(`api/actions/${id}`, { yes }) } catch (e) { fail(e) }
  await refresh()
}
const card = (a) => {
  const open = a.status === 'proposed'
  return el('div', { className: `card ${open ? 'open' : ''}` }, el('h3', {}, t(a.tool)), aboutAction(a), a.amount && el('div', {}, el('b', {}, money(a.amount))),
    open ? [a.needs_approval && el('p', { className: 'small' }, t('then_person')), el('div', { className: 'row' }, el('button', { className: 'decide', onclick: (e) => { e.target.disabled = true; answer(a.id, true) } }, t(`yes_${a.tool}`).replace('{m}', money(a.amount ?? 0))), el('button', { onclick: () => answer(a.id, false) }, t('no')))] : el('p', { className: 'small soft' }, t(a.status)))
}
const message = (m) => m.action ? card(m.action) : el('div', {},
  m.sender === 'person' && el('p', { className: 'who' }, m.staff), el('div', { className: `say from-${m.sender}`, dir: 'auto' }, m.body),
  m.sources.map((s) => el('details', {}, el('summary', {}, `${t('source')}: ${s.title}`), el('p', { dir: 'auto' }, s.text))))

const draw = once((c) => {
  const box = $('talk'), low = box.scrollHeight - box.scrollTop - box.clientHeight < 120
  const sanad = c.handled_by === 'sanad'
  $('with').textContent = t(sanad ? 'with_sanad' : 'with_person')
  $('about').textContent = sanad ? t(c.stand_in ? 'stand_in' : 'about_sanad') : t('about_person')
  $('person').hidden = !sanad || !c.messages.length
  box.replaceChildren(...(c.messages.length ? [] : [el('div', { className: 'starters' }, el('h3', {}, t('hello')), ASK.map((q) => el('button', { onclick: () => send(q[language() === 'ar' ? 0 : 1]) }, q[language() === 'ar' ? 0 : 1])))]),
    ...c.messages.map((m) => { const e = message(m); if (m.sender === 'customer') e.style.alignSelf = 'flex-end'; return e }), ...(c.thinking ? [el('p', { className: 'waiting' }, t('thinking'))] : []))
  if (low || c.messages.at(-1)?.sender === 'customer') box.scrollTop = box.scrollHeight
  if (c.messages.some((m) => m.action)) loadOrders()
})
async function refresh() {
  clearTimeout(timer)
  try { last = await api('api/chat'); draw(last) } catch (e) { if (e.status === 401) return show(false) }
  clearTimeout(timer); timer = setTimeout(refresh, document.hidden ? 8000 : last?.thinking ? 700 : 1800)
}
const drawOrders = once((list) => $('orders').replaceChildren(...list.map((o) => el('li', {},
  el('b', {}, el('bdi', {}, o.id)), el('div', { className: 'status soft' }, t(o.status).replace('{d}', o.delivered_at ? day(o.delivered_at) : '')),
  o.items.map((i) => el('div', { className: 'line' }, el('bdi', {}, item(i.sku)), i.quantity > 1 && el('bdi', { className: 'soft' }, `×${i.quantity}`), el('span', { className: 'gap' }), el('bdi', {}, money(i.price * i.quantity)))),
  o.refunds.map((r) => el('div', { className: 'back' }, t('refunded').replace('{m}', money(r.amount))))))))
async function loadOrders() { try { orders = await api('api/orders'); drawOrders(orders) } catch (e) { if (e.status === 503) fail(e) } }

$('ask').onsubmit = async (e) => { e.preventDefault(); $('wrong').textContent = ''; try { await api('api/code', { phone: $('phone').value.replace(/[\s-]/g, '') }); $('ask').hidden = true; $('use').hidden = false; $('code').focus() } catch (x) { fail(x, 'wrong') } }
$('use').onsubmit = async (e) => { e.preventDefault(); try { await api('api/login', { phone: $('phone').value.replace(/[\s-]/g, ''), code: $('code').value }); $('wrong').textContent = ''; $('code').value = ''; $('ask').hidden = false; $('use').hidden = true; show(true) } catch (x) { fail(x, 'wrong') } }
$('again').onclick = () => { $('ask').hidden = false; $('use').hidden = true; $('wrong').textContent = '' }
$('write').onsubmit = (e) => { e.preventDefault(); const v = $('text').value.trim(); if (v) send(v) }
$('text').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('write').requestSubmit() } }
$('person').onclick = async () => { try { await api('api/person', {}) } catch (e) { fail(e) } refresh() }
$('out').onclick = async () => { await api('api/logout', {}); show(false) }
switchLanguage(t, () => { document.title = language() === 'ar' ? 'سراج: المساعدة' : 'Seraj: help'; if (last) { draw(last); drawOrders(orders) } })
show(await api('api/chat').then(() => true, () => false))

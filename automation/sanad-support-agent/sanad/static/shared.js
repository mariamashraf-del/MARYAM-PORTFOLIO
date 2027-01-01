/** Small helpers for both pages. Text always goes in as text, never as HTML. */
export const el = (tag, props = {}, ...kids) => {
  const { data, ...rest } = props
  const e = Object.assign(document.createElement(tag), rest)
  Object.assign(e.dataset, data)
  e.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false))
  return e
}
export const $ = (id) => document.getElementById(id)
let lang = 'ar'
try { lang = localStorage.getItem('sanad-lang') ?? 'ar' } catch { /* storage is off */ }
export const language = () => lang
export const pick = (words) => (key) => words[key]?.[lang === 'ar' ? 0 : 1] ?? key
export const switchLanguage = (t, draw) => {
  const apply = () => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t)
    for (const e of document.querySelectorAll('[data-hint]')) e.placeholder = t(e.dataset.hint)
    for (const e of document.querySelectorAll('.lang')) e.textContent = lang === 'ar' ? 'English' : 'العربية'
    draw()
  }
  for (const e of document.querySelectorAll('.lang')) e.onclick = () => {
    lang = lang === 'ar' ? 'en' : 'ar'
    try { localStorage.setItem('sanad-lang', lang) } catch { /* storage is off */ }
    apply()
  }
  apply()
}
export async function api(path, body) {
  const res = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(typeof data.detail === 'string' ? data.detail : 'error'), { status: res.status })
  return data
}
export const money = (n) => `${Number(n).toLocaleString('en-US')} ${lang === 'ar' ? 'جنيه' : 'EGP'}`
export const time = (s) => new Date(s).toLocaleTimeString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { hour: 'numeric', minute: '2-digit' })
export const day = (s) => new Date(s).toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long' })
export const ITEMS = { 'MADA-LAMP': ['أباجورة مدى', 'Mada table lamp'], 'SAHAR-LAMP': ['أباجورة سهر', 'Sahar floor lamp'], 'NOJOUM-CH': ['نجفة نجوم', 'Nojoum chandelier'], 'BULB-E27': ['لمبة LED قاعدة E27', 'E27 LED bulb'] }
export const item = (sku) => ITEMS[sku]?.[lang === 'ar' ? 0 : 1] ?? sku
/** Redraws only if something changed, so that an open text field or menu stays as it is. */
export const once = (draw) => { let last = ''; return (data) => { const now = lang + JSON.stringify(data); if (now !== last) { last = now; draw(data) } } }
export const ACTION = {
  refund_item: ['رد مبلغ منتج', 'Refund an item'], cancel_order: ['إلغاء الطلب', 'Cancel the order'], change_address: ['تغيير عنوان التوصيل', 'Change the delivery address'],
  proposed: ['مستني تأكيد العميل', 'Waiting for the customer'], awaiting_approval: ['عند زميل للمراجعة', 'With a colleague'], ready: ['بيتنفذ', 'On its way'], running: ['بيتنفذ', 'On its way'],
  done: ['اتنفذ', 'Done'], refused: ['ماتنفذش', 'Not done'], dropped: ['اتلغى من غير تنفيذ', 'Dropped, nothing was done'], failed: ['محتاج متابعة من زميل', 'Needs a colleague'],
}
export const aboutAction = (a) => [
  el('span', {}, `${lang === 'ar' ? 'طلب رقم' : 'Order'} ${a.order_id}`),
  a.args.sku && el('span', {}, `${item(a.args.sku)}${a.args.quantity > 1 ? ` ×${a.args.quantity}` : ''}`),
  a.args.address && el('bdi', {}, a.args.address),
].filter(Boolean).map((x) => el('div', {}, x))

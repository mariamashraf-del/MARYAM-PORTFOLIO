// Every word a customer receives. The AI never writes to customers, so it can't promise anything.
// Messages marked "template" can start a conversation. WhatsApp must approve their texts first; docs/SETUP.md lists them.

const BUTTONS = { confirm: { ar: 'تأكيد الطلب', en: 'Confirm order' }, edit_address: { ar: 'تعديل العنوان', en: 'Change address' }, cancel: { ar: 'إلغاء الطلب', en: 'Cancel order' } }
const ALL = ['confirm', 'edit_address', 'cancel']
const PARTS = {
  ar: { city: 'المحافظة', area: 'المنطقة', street: 'اسم الشارع', building: 'رقم العمارة أو علامة مميزة' },
  en: { city: 'city', area: 'area', street: 'street name', building: 'building number or a landmark' },
}

export const MESSAGES = {
  ask_confirm: {
    template: true, buttons: ALL, params: ['name', 'order', 'shop', 'total', 'address'],
    ar: 'أهلًا {name}، وصلنا طلبك {order} من {shop}.\nالمبلغ عند الاستلام: {total}\nالعنوان: {address}\nنأكد الطلب؟',
    en: 'Hi {name}, we have your order {order} from {shop}.\nTo pay on delivery: {total}\nAddress: {address}\nShall we send it?',
  },
  remind: {
    template: true, buttons: ALL, params: ['name', 'order', 'total'],
    ar: 'أهلًا {name}، طلبك {order} بمبلغ {total} لسه مستني تأكيدك قبل ما نشحنه. نأكده؟',
    en: 'Hi {name}, your order {order} for {total} is waiting for your yes before we send it. Shall we?',
  },
  auto_confirmed: {
    template: true, buttons: ['edit_address', 'cancel'], params: ['name', 'order', 'total', 'address'],
    ar: 'أهلًا {name}، طلبك {order} بيتجهز للشحن.\nالمبلغ عند الاستلام: {total}\nالعنوان: {address}\nلو في حاجة محتاجة تتغير، بلغنا هنا.',
    en: 'Hi {name}, your order {order} is being packed.\nTo pay on delivery: {total}\nAddress: {address}\nIf something needs to change, tell us here.',
  },
  confirmed: { template: true, params: ['order', 'total'], ar: 'تمام، طلبك {order} اتأكد وهيتشحن. المبلغ عند الاستلام: {total}.', en: 'Done. Your order {order} is confirmed and on its way to the courier. To pay on delivery: {total}.' },
  cancelled: { template: true, params: ['order'], ar: 'لغينا طلبك {order}، ومش مطلوب منك أي حاجة. نتشرف بيك في أي وقت.', en: 'Your order {order} is cancelled and there is nothing to pay. You’re welcome back any time.' },
  confirmed_for: { ar: 'تمام، طلبك {order} متأكد وهيوصلك يوم {day}.', en: 'Done. Your order {order} will arrive on {day}.' },
  ask_address: { ar: 'تمام. ناقصنا {missing} عشان المندوب يوصلك. ممكن تكتبها هنا؟', en: 'Thanks. To find you, the courier still needs the {missing}. Could you write it here?' },
  ask_new_address: { ar: 'اكتب العنوان الجديد هنا: المنطقة، الشارع، رقم العمارة، وأي علامة مميزة.', en: 'Write the new address here: area, street, building number and any landmark.' },
  check_address: { buttons: ALL, ar: 'العنوان بقى: {address}\nنأكد الطلب على كده؟', en: 'The address is now: {address}\nShall we send it there?' },
  ask_day: { ar: 'مفيش مشكلة. تحب الطلب يوصلك يوم إيه؟', en: 'No problem. Which day should it arrive?' },
  clarify: { buttons: ALL, ar: 'معلش، مش متأكدين إننا فهمنا. اختار من هنا:', en: 'Sorry, we’re not sure we understood. Please choose:' },
  text_only: { buttons: ALL, ar: 'معلش، مش بنقدر نفتح الصور أو الرسايل الصوتية هنا. ممكن تكتب، أو تختار من هنا:', en: 'Sorry, we can’t open photos or voice notes here. Please write, or choose:' },
  being_checked: { ar: 'وصلتنا رسالتك. حد من فريقنا هيراجع طلبك {order} ويرد عليك.', en: 'We have your message. Someone from our team will look at order {order} and get back to you.' },
  already_shipped: { ar: 'طلبك {order} خرج مع المندوب. رقم الشحنة: {tracking}.', en: 'Your order {order} is already with the courier. Tracking number: {tracking}.' },
  order_closed: { ar: 'طلبك {order} مقفول عندنا. لو محتاج حاجة، كلم خدمة العملاء: {support}.', en: 'Your order {order} is closed. If you need anything, call us: {support}.' },
}

export function addressLine(order) {
  const a = order.address ?? {}
  const parts = [a.building, a.street, a.floor, a.landmark, a.area, a.city].filter(Boolean)
  return a.street ? parts.join('، ') : order.address_text
}

/** Builds the text and the WhatsApp Cloud API request for one message. */
export function buildMessage(key, c) {
  const { order, customer, settings } = c
  const m = MESSAGES[key]
  if (!m) throw new Error(`There is no message called ${key}`)
  const lang = customer.language === 'en' ? 'en' : 'ar'
  const values = {
    name: customer.name.split(/\s+/)[0], order: order.shop_order_id, shop: settings.shop_name[lang], support: settings.support_phone, tracking: order.tracking ?? '',
    total: `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(order.total)} ${lang === 'ar' ? (settings.currency_ar[order.currency] ?? order.currency) : order.currency}`,
    address: addressLine(order), missing: order.address_missing.map((p) => PARTS[lang][p]).join(lang === 'ar' ? ' و' : ' and the '),
    day: order.deliver_on ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${order.deliver_on}T12:00:00Z`)) : '',
  }
  const fill = (t) => t.replace(/\{(\w+)\}/g, (_, k) => values[k])
  const text = fill(m[lang])
  const payload = (b) => `${b}:${order.id}`
  const to = customer.phone.slice(1)
  const base = { messaging_product: 'whatsapp', recipient_type: 'individual', to }

  // Outside 24 hours from the customer's last message, WhatsApp only accepts approved templates.
  if (!customer.window_open) {
    if (!m.template) return { text, request: null, problem: `"${key}" can’t be sent: the customer last wrote more than 24 hours ago.` }
    return {
      text,
      request: { ...base, type: 'template', template: { name: `takeed_${key}`, language: { code: lang }, components: [
        // Template values may not contain line breaks.
        { type: 'body', parameters: m.params.map((p) => ({ type: 'text', text: String(values[p]).replace(/\s+/g, ' ') })) },
        ...(m.buttons ?? []).map((b, i) => ({ type: 'button', sub_type: 'quick_reply', index: String(i), parameters: [{ type: 'payload', payload: payload(b) }] })),
      ] } },
    }
  }
  if (m.buttons) return { text, request: { ...base, type: 'interactive', interactive: { type: 'button', body: { text }, action: { buttons: m.buttons.map((b) => ({ type: 'reply', reply: { id: payload(b), title: BUTTONS[b][lang] } })) } } } }
  return { text, request: { ...base, type: 'text', text: { body: text, preview_url: false } } }
}
export { BUTTONS }

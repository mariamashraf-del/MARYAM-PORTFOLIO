import { isGrounded } from './text.js'

// Every business decision is made here, by plain rules. Nothing in this file calls a service or reads a clock.
// A decision says where the order goes, which fields change, which message to send and whether to ship.

const REQUIRED = ['city', 'area', 'street']

export function missingParts(address) {
  const a = address ?? {}
  const missing = REQUIRED.filter((p) => !a[p])
  if (!a.building && !a.landmark) missing.push('building')
  return missing
}

export function scoreRisk({ order, customer, twin, missing, settings }) {
  const reasons = []
  const add = (points, text) => reasons.push({ points, text })
  if (customer.refused > 0) add(Math.min(70, customer.refused * 35), customer.refused === 1 ? 'Refused one delivery before' : `Refused ${customer.refused} deliveries before`)
  if (customer.delivered > 0) add(-Math.min(30, customer.delivered * 15), customer.delivered === 1 ? 'Accepted one delivery before' : `Accepted ${customer.delivered} deliveries before`)
  else add(15, 'No delivery accepted yet')
  if (order.total >= settings.high_value) add(20, `Worth ${settings.high_value} ${order.currency} or more`)
  if (missing.length) add(15, 'Address is incomplete')
  if (order.items.some((i) => i.quantity >= 5)) add(10, 'Five or more of one item')
  if (customer.open_orders > 2) add(20, `${customer.open_orders} orders open at once`)
  if (twin) add(25, `Same items as order ${twin}, less than an hour apart`)
  const score = Math.max(0, Math.min(100, reasons.reduce((n, r) => n + r.points, 0)))
  return { score, band: score >= settings.high_risk ? 'high' : score >= settings.low_risk ? 'medium' : 'low', reasons }
}

/** The hour and minute in the shop's time zone. */
function clock(date, timeZone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', year: 'numeric', month: '2-digit', day: '2-digit', hourCycle: 'h23' }).formatToParts(date).map((x) => [x.type, x.value]))
  return { minutes: Number(p.hour) * 60 + Number(p.minute), day: `${p.year}-${p.month}-${p.day}` }
}
export const localDay = (now, timeZone) => clock(new Date(now), timeZone).day
export const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** When to write next. Times that fall in the quiet hours move to the morning. */
export function nextTime(now, minutes, settings) {
  const at = new Date(Date.parse(now) + minutes * 60_000)
  const m = clock(at, settings.time_zone).minutes
  const [from, to] = [settings.quiet_from * 60, settings.quiet_to * 60]
  const quiet = from > to ? m >= from || m < to : m >= from && m < to
  if (quiet) at.setTime(at.getTime() + ((to - m + 1440) % 1440) * 60_000)
  return at.toISOString()
}

const wait = (c) => nextTime(c.now, c.settings.remind_after, c.settings)
const review = (reason, more = {}) => ({ to: 'needs_review', ...more, set: { ...more.set, review_reason: reason } })

/** A new order: ship it, ask about it, or give it to a person. */
export function decideNewOrder(c) {
  const { order, customer } = c
  if (order.status !== 'new') return { to: null, note: 'Order was already handled', actor: 'rules' }
  const read = c.reading?.ok ? c.reading.value : null
  const address = { ...read?.address, ...Object.fromEntries(Object.entries(order.address).filter(([, v]) => v)) }
  // If the AI couldn't be reached we don't know what is missing, so the customer is shown the address as typed and asked to check it.
  const missing = read ? missingParts(address) : []
  const risk = scoreRisk({ ...c, missing })
  const set = { address, address_missing: missing, risk_score: risk.score, risk_band: risk.band, risk_reasons: risk.reasons }
  const base = { actor: 'rules' }
  if (customer.opted_out) return { ...base, ...review('This customer asked us not to write. Call them.', { set }), note: 'Customer does not want messages' }
  if (order.payment === 'prepaid' && read && !missing.length) return { ...base, to: 'confirmed', set: { ...set, customer_ok: true }, note: 'Paid online with a full address', ship: true }
  if (order.payment === 'cod' && read && risk.band === 'low' && !missing.length && customer.delivered >= 1) return { ...base, to: 'confirmed', set: { ...set, customer_ok: true }, note: 'Low risk, confirmed without asking', say: 'auto_confirmed', ship: true }
  return { ...base, to: 'awaiting_customer', set: { ...set, asked: 'confirm', next_action_at: wait(c) }, note: `Asked the customer, ${risk.band} risk`, say: 'ask_confirm' }
}

function accept(c, set, note) {
  const { order } = c
  const missing = set.address_missing ?? order.address_missing
  const ok = { ...set, customer_ok: true }
  if (missing.length) return { to: order.status === 'awaiting_customer' ? null : 'awaiting_customer', set: { ...ok, asked: 'address', next_action_at: wait(c) }, note: `${note}, address still incomplete`, say: 'ask_address' }
  if (order.risk_band === 'high') return review('The customer said yes, but the order is high risk.', { set: ok, note: `${note}, high risk`, say: 'being_checked' })
  return { to: 'confirmed', set: ok, note, say: 'confirmed', ship: true }
}

/** What a customer's message does to their order. */
export function decideMessage(c) {
  const { order, customer, event, settings } = c
  const reading = c.reading?.ok ? c.reading.value : null
  const base = { actor: 'customer', wa_id: event.wa_id, ...(reading && { reading }), ...(reading && { customer: { language: reading.language } }) }
  const done = (d) => ({ ...base, ...d, customer: { ...base.customer, ...d.customer } })
  const intent = event.type === 'button' ? event.button_action : reading?.intent

  if (intent === 'stop') return done({ ...(order.status === 'awaiting_customer' ? review('This customer asked us not to write. Call them.') : { to: null }), customer: { opted_out: true }, note: 'Asked for no more messages' })
  if (['delivered', 'refused', 'cancelled'].includes(order.status)) return done({ to: null, note: 'Wrote about a finished order', say: 'order_closed' })
  if (order.status === 'shipped') return done({ to: null, note: 'Wrote after the order left', say: 'already_shipped' })
  if (order.status === 'needs_review') return done({ to: null, note: 'Wrote while a person is looking at the order' })
  if (!c.named && c.waiting > 1) return done(review('The customer has several open orders and didn’t say which one.', { note: 'Unclear which order', say: 'being_checked' }))

  if (event.type !== 'button') {
    if (event.type === 'text' && !reading) return done(review(`The AI couldn’t read the reply: ${c.reading?.error ?? 'no answer'}`, { note: 'Reply not read', say: 'being_checked' }))
    if (event.type !== 'text' || intent === 'unclear' || reading.confidence < (intent === 'cancel' ? Math.max(0.8, settings.min_confidence) : settings.min_confidence)) {
      if (order.unclear_replies >= 1) return done(review('Two replies in a row were unclear.', { note: 'Unclear again', say: 'being_checked' }))
      return done({ to: null, set: { unclear_replies: 1, ...(order.status === 'awaiting_customer' && { next_action_at: wait(c) }) }, note: event.type === 'text' ? 'Reply was unclear' : `Sent a ${event.type}, which can’t be read`, say: event.type === 'text' ? 'clarify' : 'text_only' })
    }
  }
  const set = { unclear_replies: 0 }

  if (intent === 'confirm') return order.status === 'confirmed' ? done({ to: null, set, note: 'Confirmed again' }) : done(accept(c, set, 'Customer confirmed'))
  if (intent === 'cancel') return done({ to: 'cancelled', set, note: 'Customer cancelled', say: 'cancelled' })
  if (intent === 'edit_address' && order.status === 'confirmed') return done(review('The customer wants to change the address after confirming.', { set, note: 'Wants to change the address', say: 'being_checked' }))
  if (intent === 'edit_address') return done({ to: null, set: { ...set, asked: 'address', next_action_at: wait(c) }, note: 'Wants to change the address', say: 'ask_new_address' })

  if (intent === 'change_address') {
    const given = reading.address
    if (!Object.keys(given).length && order.status !== 'confirmed') return done({ to: null, set: { ...set, asked: 'address', next_action_at: wait(c) }, note: 'Wants to change the address', say: 'ask_new_address' })
    // A new street means a new place, so the old building and floor no longer apply.
    const moved = given.street && order.address.street && !isGrounded(given.street, order.address.street)
    const address = { ...(moved ? { city: order.address.city, area: order.address.area } : order.address), ...given }
    const next = { ...set, address, address_missing: missingParts(address) }
    if (order.status === 'confirmed') return done(review('The customer changed the address after confirming.', { set: next, note: 'Address changed', say: 'being_checked' }))
    if (next.address_missing.length) return done({ to: null, set: { ...next, asked: 'address', next_action_at: wait(c) }, note: 'Part of an address received', say: 'ask_address' })
    if (order.customer_ok) return done(accept(c, next, 'Address completed'))
    return done({ to: null, set: { ...next, asked: 'confirm', next_action_at: wait(c) }, note: 'Address updated', say: 'check_address' })
  }

  if (intent === 'postpone') {
    const day = reading?.postpone_to
    const today = localDay(c.now, settings.time_zone)
    if (!day && order.asked === 'day') return done(review('The customer wants a later day, but didn’t say which.', { set, note: 'No day given again', say: 'being_checked' }))
    if (!day) return done({ to: null, set: { ...set, asked: 'day', ...(order.status === 'awaiting_customer' && { next_action_at: wait(c) }) }, note: 'Wants a later day', say: 'ask_day' })
    if (day <= today || day > addDays(today, settings.max_postpone)) return done(review(`The customer asked for ${day}, which we can’t promise.`, { set, note: 'Asked for a day out of range', say: 'being_checked' }))
    if (order.status === 'confirmed') return done({ to: null, set: { ...set, deliver_on: day }, note: `Moved to ${day}`, say: 'confirmed_for' })
    const d = accept(c, { ...set, deliver_on: day }, `Confirmed for ${day}`)
    return done(d.to === 'confirmed' ? { ...d, say: 'confirmed_for' } : d)
  }
  return done(review(intent === 'question' ? 'The customer asked a question.' : 'The customer wants to change the order.', { set, note: intent === 'question' ? 'Asked a question' : 'Wants to change the order', say: 'being_checked' }))
}

/** Timers, the courier and people in the office. */
export function decideAction(c) {
  const { order, event, settings } = c
  const today = localDay(c.now, settings.time_zone)
  if (event.kind === 'due' || event.action === 'remind') {
    if (order.status === 'confirmed') return { to: null, actor: 'timer', note: 'Time to ship', ship: true }
    if (order.status !== 'awaiting_customer') return { skip: true }
    const by = event.by ? `office: ${event.by}` : 'timer'
    if (order.reminders >= settings.max_reminders) return { ...review('No reply after all reminders. Call the customer.'), actor: by, note: 'No reply' }
    return { to: null, actor: by, set: { reminders: order.reminders + 1, next_action_at: wait(c) }, note: `Reminder ${order.reminders + 1} sent`, say: 'remind' }
  }
  if (event.kind === 'courier') {
    if (order.status !== 'shipped') return { skip: true }
    return event.status === 'delivered'
      ? { to: 'delivered', actor: 'courier', customer: { delivered: 1 }, note: 'Delivered and paid' }
      : { to: 'refused', actor: 'courier', customer: { refused: 1 }, note: 'Refused at the door' }
  }
  const actor = `office: ${event.by}`
  if (event.action === 'approve' && ['needs_review', 'awaiting_customer'].includes(order.status)) {
    const late = order.deliver_on && order.deliver_on <= today ? { deliver_on: addDays(today, 1) } : {}
    return { to: 'confirmed', actor, set: { customer_ok: true, ship_attempts: 0, ...late, ...(event.address && { address: event.address, address_missing: [] }) }, note: 'Approved by the office', say: 'confirmed', ship: true }
  }
  if (event.action === 'ship_now' && order.status === 'confirmed') return { to: null, actor, set: { deliver_on: addDays(today, 1) }, note: 'Sent off early by the office', ship: true }
  if (event.action === 'cancel' && ['needs_review', 'awaiting_customer', 'confirmed'].includes(order.status)) return { to: 'cancelled', actor, note: 'Cancelled by the office', say: 'cancelled' }
  if (event.action === 'ask_again' && order.status === 'needs_review' && !c.customer.opted_out) return { to: 'awaiting_customer', actor, set: { asked: 'confirm', unclear_replies: 0, reminders: 0, next_action_at: wait(c) }, note: 'Asked the customer again', say: 'ask_confirm' }
  return { skip: true }
}

/** Ship now, or wait until the day before the one the customer chose. */
export function shipWhen(c) {
  const { order, settings } = c
  const day = order.deliver_on && addDays(order.deliver_on, -1)
  if (order.status !== 'confirmed') return { ship: false }
  if (!day || day <= localDay(c.now, settings.time_zone)) return { ship: true }
  // 08:00 UTC is mid-morning in Egypt and the Gulf all year.
  return { ship: false, at: `${day}T08:00:00.000Z` }
}

/** What to do with the courier's answer. */
export function decideShipment(c, answer) {
  const { order, settings } = c
  const code = Number(answer.statusCode ?? 0)
  if (code >= 200 && code < 300 && answer.body?.tracking_number) return { to: 'shipped', actor: 'courier', set: { tracking: String(answer.body.tracking_number) }, note: `Handed to the courier, ${answer.body.tracking_number}` }
  const why = String(answer.body?.error ?? answer.error ?? `status ${code}`).slice(0, 160)
  if (code >= 400 && code < 500 && code !== 429 && code !== 408) return { ...review(`The courier refused the shipment: ${why}`), actor: 'courier', note: 'Courier refused the shipment' }
  const attempts = order.ship_attempts + 1
  if (attempts >= 4) return { ...review(`The courier couldn’t be reached ${attempts} times.`, { set: { ship_attempts: attempts } }), actor: 'system', note: 'Courier not reachable' }
  return { to: null, actor: 'system', set: { ship_attempts: attempts, next_action_at: new Date(Date.parse(c.now) + settings.retry_seconds * 1000 * 2 ** attempts).toISOString() }, note: `Courier not reachable, attempt ${attempts}` }
}

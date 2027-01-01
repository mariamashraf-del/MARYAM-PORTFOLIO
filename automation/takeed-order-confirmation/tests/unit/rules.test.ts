import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildMessage, MESSAGES } from '../../logic/messages.js'
import { decideAction, decideMessage, decideNewOrder, decideShipment, missingParts, nextTime, scoreRisk, shipWhen } from '../../logic/rules.js'

const settings = { shop_name: { ar: 'بيت ورد', en: 'Beit Ward' }, support_phone: '16000', time_zone: 'Africa/Cairo', currency_ar: { EGP: 'جنيه' }, high_value: 3000, low_risk: 15, high_risk: 60, min_confidence: 0.6, remind_after: 180, max_reminders: 2, quiet_from: 22, quiet_to: 9, max_postpone: 14, retry_seconds: 10 }
const full = { city: 'الجيزة', area: 'المهندسين', street: 'شارع سوريا', building: '14' }
const now = '2027-01-05T10:00:00Z' // Tuesday noon in Cairo
type Any = any // eslint-disable-line
const order = (o: Any = {}) => ({ id: 1, shop_order_id: 'BW-1', status: 'awaiting_customer', payment: 'cod', total: 800, currency: 'EGP', items: [{ quantity: 1 }], address: full, address_text: 'x', address_missing: [], risk_band: 'medium', customer_ok: false, unclear_replies: 0, reminders: 0, ship_attempts: 0, deliver_on: null, tracking: null, ...o })
const customer = (c: Any = {}) => ({ name: 'Sara M', phone: '+201000000021', language: 'ar', delivered: 0, refused: 0, open_orders: 1, opted_out: false, window_open: true, ...c })
const read = (v: Any = {}) => ({ ok: true, value: { intent: 'confirm', confidence: 0.95, address: {}, postpone_to: null, language: 'ar', ...v } })
const fresh = (o: Any = {}, c: Any = {}, reading: Any = read({ address: full })): Any => decideNewOrder({ order: order({ status: 'new', address: {}, ...o }), customer: customer(c), twin: null, settings, now, reading } as Any)
const says = (reading: Any, o: Any = {}, more: Any = {}): Any => decideMessage({ order: order(o), customer: customer(), event: { type: 'text', wa_id: 'w' }, waiting: 1, named: false, settings, now, reading, ...more } as Any)
const taps = (action: string, o: Any = {}): Any => says(null, o, { event: { type: 'button', button_action: action, wa_id: 'w' }, named: true })

test('risk adds up from reasons that people can read', () => {
  const r = scoreRisk({ order: order({ total: 3500 }), customer: customer({ refused: 2 }), twin: null, missing: ['building'], settings } as Any)
  assert.equal(r.score, 100)
  assert.equal(r.band, 'high')
  assert.ok(r.reasons.some((x: Any) => x.text === 'Refused 2 deliveries before'))
  assert.equal(scoreRisk({ order: order(), customer: customer({ delivered: 3 }), twin: null, missing: [], settings } as Any).band, 'low')
})
test('a landmark can stand in for a building number', () => {
  assert.deepEqual(missingParts({ ...full, building: undefined, landmark: 'جنب البنك' }), [])
  assert.deepEqual(missingParts({}), ['city', 'area', 'street', 'building'])
})
test('a known customer with a full address is not asked', () => {
  const d = fresh({}, { delivered: 2 })
  assert.deepEqual([d.to, d.say, d.ship], ['confirmed', 'auto_confirmed', true])
})
test('everyone else is asked first', () => {
  assert.deepEqual([fresh().to, fresh().say, fresh().ship], ['awaiting_customer', 'ask_confirm', undefined])
  assert.equal(fresh({}, { delivered: 2 }, { ok: false, error: 'down' }).to, 'awaiting_customer', 'an unread address is never confirmed by itself')
})
test('a paid order with a full address ships without a question', () => assert.equal(fresh({ payment: 'prepaid' }).ship, true))
test('a customer who opted out is called, not messaged', () => { const d = fresh({}, { opted_out: true }); assert.deepEqual([d.to, d.say], ['needs_review', undefined]) })
test('an order that was already handled is left alone', () => assert.equal(fresh({ status: 'shipped' }).to, null))

test('yes ships a complete order, and asks for the address of an incomplete one', () => {
  assert.equal(says(read()).ship, true)
  const d = says(read(), { address_missing: ['building'] })
  assert.deepEqual([d.to, d.say, d.set.customer_ok], [null, 'ask_address', true])
})
test('a yes on a high-risk order still goes to a person', () => assert.equal(taps('confirm', { risk_band: 'high' }).to, 'needs_review'))
test('an address after a yes finishes the order', () => {
  const d = says(read({ intent: 'change_address', address: { building: 'عمارة 12' } }), { customer_ok: true, address: { ...full, building: undefined }, address_missing: ['building'] })
  assert.deepEqual([d.to, d.ship, d.set.address.building, d.set.address.street], ['confirmed', true, 'عمارة 12', 'شارع سوريا'])
})
test('a new street drops the old building, and the new address is read back', () => {
  const d = says(read({ intent: 'change_address', address: { street: 'شارع التحرير' } }))
  assert.deepEqual(d.set.address_missing, ['building'])
  const e = says(read({ intent: 'change_address', address: { street: 'شارع التحرير', building: '5' } }))
  assert.deepEqual([e.to, e.say, e.ship], [null, 'check_address', undefined])
})
test('a doubtful cancellation is asked about, a clear one is done', () => {
  assert.equal(says(read({ intent: 'cancel', confidence: 0.7 })).say, 'clarify')
  assert.equal(says(read({ intent: 'cancel', confidence: 0.9 })).to, 'cancelled')
})
test('two unclear replies bring in a person', () => {
  assert.equal(says(read({ intent: 'unclear' })).say, 'clarify')
  assert.equal(says(read({ intent: 'unclear' }), { unclear_replies: 1 }).to, 'needs_review')
  assert.equal(says(null, {}, { event: { type: 'audio', wa_id: 'w' } }).say, 'text_only')
})
test('when the AI gives no usable answer a person gets the order', () => assert.match(says({ ok: false, error: 'The answer was not JSON.' }).set.review_reason, /not JSON/))
test('a later day must be within two weeks', () => {
  assert.deepEqual([says(read({ intent: 'postpone', postpone_to: '2027-01-07' })).say, says(read({ intent: 'postpone', postpone_to: '2027-01-07' })).set.deliver_on], ['confirmed_for', '2027-01-07'])
  for (const day of ['2027-01-05', '2026-12-01', '2027-03-01']) assert.equal(says(read({ intent: 'postpone', postpone_to: day })).to, 'needs_review')
  assert.equal(says(read({ intent: 'postpone' })).say, 'ask_day')
  assert.equal(says(read({ intent: 'postpone' }), { asked: 'day' }).to, 'needs_review', 'asked once, not forever')
})
test('with several open orders nobody guesses', () => {
  assert.equal(says(read(), {}, { waiting: 2 }).to, 'needs_review')
  assert.equal(says(read(), {}, { waiting: 2, named: true }).to, 'confirmed')
})
test('nothing a customer writes moves an order that left or ended', () => {
  for (const status of ['shipped', 'delivered', 'refused', 'cancelled', 'needs_review']) for (const intent of ['confirm', 'cancel', 'postpone', 'change_address']) {
    const d = says(read({ intent, postpone_to: '2027-01-07', address: full }), { status })
    assert.deepEqual([d.to, d.ship], [null, undefined], `${intent} while ${status}`)
  }
})
test('stop is always respected', () => assert.equal(says(read({ intent: 'stop' }), { status: 'shipped' }).customer.opted_out, true))

test('reminders end with a phone call', () => {
  const due = (o: Any): Any => decideAction({ order: order(o), customer: customer(), event: { kind: 'due' }, settings, now } as Any)
  assert.deepEqual([due({}).say, due({}).set.reminders], ['remind', 1])
  assert.equal(due({ reminders: 2 }).to, 'needs_review')
  assert.equal(due({ status: 'cancelled' }).skip, true)
  assert.equal(due({ status: 'confirmed' }).ship, true)
})
test('nobody is written to at night', () => {
  assert.equal(nextTime('2027-01-05T10:00:00Z', 180, settings), '2027-01-05T13:00:00.000Z')
  assert.equal(nextTime('2027-01-05T19:30:00Z', 180, settings), '2027-01-06T07:00:00.000Z', '00:30 in Cairo moves to 09:00')
  assert.equal(nextTime('2027-07-05T18:00:00Z', 180, settings), '2027-07-06T06:00:00.000Z', 'summer time counts')
})
test('an order for later waits until the day before', () => {
  const w = (deliver_on: Any, status = 'confirmed') => shipWhen({ order: order({ status, deliver_on }), settings, now } as Any)
  assert.deepEqual(w('2027-01-09'), { ship: false, at: '2027-01-08T08:00:00.000Z' })
  assert.equal(w('2027-01-06').ship, true)
  assert.equal(w(null, 'shipped').ship, false)
})
test('the courier: success, refusal and breakdown', () => {
  const s = (a: Any, o: Any = {}): Any => decideShipment({ order: order({ status: 'confirmed', ...o }), settings, now } as Any, a)
  assert.equal(s({ statusCode: 200, body: { tracking_number: 'BX1' } }).to, 'shipped')
  assert.equal(s({ statusCode: 422, body: { error: 'No service here' } }).to, 'needs_review')
  assert.equal(s({ statusCode: 503, body: {} }).set.next_action_at, '2027-01-05T10:00:20.000Z')
  assert.equal(s({ error: 'ECONNREFUSED' }, { ship_attempts: 3 }).to, 'needs_review')
  assert.equal(s({ statusCode: 200, body: {} }).to, null, 'an answer without a number is not a success')
})

test('every message fills its blanks and fits WhatsApp’s limits', () => {
  for (const language of ['ar', 'en']) for (const key of Object.keys(MESSAGES)) for (const window_open of [true, false]) {
    const m: Any = buildMessage(key, { order: order({ address_missing: ['street', 'building'], deliver_on: '2027-01-07', tracking: 'BX1' }), customer: customer({ language, window_open }), settings } as Any)
    assert.doesNotMatch(m.text, /\{|undefined|null/)
    if (!m.request) { assert.match(m.problem, /24 hours/); continue }
    for (const b of m.request.interactive?.action.buttons ?? []) assert.ok(b.reply.title.length <= 20)
    for (const p of m.request.template?.components[0].parameters ?? []) assert.ok(p.text && !/\n/.test(p.text))
  }
})

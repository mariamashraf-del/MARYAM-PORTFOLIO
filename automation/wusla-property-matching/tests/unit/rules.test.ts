import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { test } from 'node:test'
import { homesCount, label, price } from '../../shared/labels.ts'
import type { Brief, Home } from '../../shared/types.ts'
import { changes, esc, note, signed } from '../../server/crm.ts'
import { type Candidate, choose } from '../../server/leads.ts'
import { ask, judge, where } from '../../server/search.ts'
import { guessPurpose, langOf } from '../../server/talk.ts'
import { compose, parse, signed as waSigned } from '../../server/whatsapp.ts'

const agent = (id: number, more: Partial<Candidate> = {}): Candidate => ({ id, areas: ['maadi'], languages: ['ar', 'en'], open: 0, last: 0, ...more })
test('the right agent: language, then area, then fewest open leads, then longest wait', () => {
  assert.equal(choose([agent(1, { languages: ['ar'] }), agent(2, { areas: ['zayed'], open: 9 })], { area: 'maadi', lang: 'en' }), 2)
  assert.equal(choose([agent(1, { areas: ['zayed'] }), agent(2, { open: 9 })], { area: 'maadi', lang: 'ar' }), 2)
  assert.equal(choose([agent(1, { open: 2 }), agent(2, { open: 1, last: 5 })], { area: 'maadi', lang: 'ar' }), 2)
  assert.equal(choose([agent(1, { last: 9 }), agent(2, { last: 5 })], { area: 'maadi', lang: 'ar' }), 2)
})
test('a known buyer keeps the same agent, unless that one did not react', () => {
  const a = [agent(1, { open: 8 }), agent(2)]
  assert.equal(choose(a, { area: 'maadi', lang: 'ar', keep: 1 }), 1)
  assert.equal(choose(a, { area: 'maadi', lang: 'ar', keep: 1, passed: [1] }), 2)
  assert.equal(choose(a, { lang: 'ar', passed: [1, 2] }), null)
  assert.equal(choose([], { lang: 'ar' }), null)
})

const home = (more: Partial<Home> = {}): Omit<Home, 'about'> => ({ id: 1, ref: 'W1', purpose: 'buy', area: 'maadi', type: 'apartment', price: 5e6, bedrooms: 3, bathrooms: 2, size: 140, floor: 2, ready: true, installments: false, features: ['lift', 'school'], ...more })
test('values never become part of the SQL text', () => {
  const evil = "maadi'); drop table homes; --" as never
  const w = where({ purpose: evil, areas: [evil], budget: 5e6, wishes: [{ quote: evil, feature: 'lift', must: true }] })
  assert.ok(!w.sql.includes('drop')); assert.equal(w.values.length, 4)
})
test('stretching adds a tenth and no more', () => {
  assert.ok(where({ budget: 6e6 }).values.includes(6e6))
  assert.ok(where({ budget: 6e6, stretch: true }).values.includes(6.6e6))
})
test('every wish gets a reason, also when it is not met', () => {
  const b: Brief = { budget: 4.8e6, bedrooms: 2, wishes: [{ quote: 'اسانسير', feature: 'lift', must: false }, { quote: 'هادية', feature: 'quiet', must: false }, { quote: 'سقف عالي', feature: null, must: false }] }
  const r = judge(home(), b, 'ar', [{ feature: 'lift', ar: 'أسانسير جديد.', en: 'A new lift.' }], new Map()).reasons
  assert.deepEqual(r.map((x) => x.kind), ['feature', 'feature', 'not_mentioned', 'over_budget', 'more_rooms'])
  assert.deepEqual(r[0], { kind: 'feature', feature: 'lift', wish: 'اسانسير', ok: true, text: 'أسانسير جديد.' })
  assert.equal((r[1] as any).ok, false); assert.equal((r[3] as any).by, 200_000)
})
test('more fulfilled wishes rank higher, and being over budget costs', () => {
  const b: Brief = { budget: 5e6, stretch: true, wishes: [{ quote: 'x', feature: 'school', must: false }] }
  const s = (h: Partial<Home>) => judge(home(h), b, 'ar', [], new Map()).score
  assert.ok(s({}) > s({ features: [] })); assert.ok(s({}) > s({ price: 5.4e6 })); assert.ok(s({ price: 5.1e6 }) > s({ features: [] }))
})
test('the question is one that helps, and is asked once', () => {
  const many = Array.from({ length: 40 }, (_, i) => home({ id: i, purpose: i % 2 ? 'buy' : 'rent', area: (['maadi', 'zayed', 'october', 'heliopolis'] as const)[i % 4], price: 1e6 * (1 + (i % 9)), bedrooms: 1 + (i % 4) }))
  assert.equal(ask(many, {}, [])?.field, 'purpose')
  const q = ask(many, { purpose: 'buy' }, [])!
  assert.equal(q.field, 'areas')
  assert.ok(q.options.every((o) => o.count > 0))
  assert.notEqual(ask(many, { purpose: 'buy' }, ['areas'])?.field, 'areas')
  assert.equal(ask(many, { purpose: 'buy' }, ['areas', 'budget', 'bedrooms', 'types']), null)
  assert.equal(ask(many.slice(0, 4), { purpose: 'buy' }, []), null)
  assert.equal(ask([], {}, []), null)
})
test('buying or renting is only guessed from clear amounts', () => {
  assert.equal(guessPurpose({ budget: 5e6 }).purpose, 'buy'); assert.equal(guessPurpose({ budget: 20_000 }).purpose, 'rent')
  assert.equal(guessPurpose({ budget: 300_000 }).purpose, undefined); assert.equal(guessPurpose({ budget: 20_000, purpose: 'buy' }).purpose, 'buy')
})

const body = '[{"eventId":1}]', now = Date.parse('2027-01-02T10:00:00Z'), url = 'https://example.com/hooks/hubspot'
const sig = (t: number, b = body) => createHmac('sha256', 's').update(`POST${url}${b}${t}`).digest('base64')
test('HubSpot signatures', () => {
  assert.ok(signed('POST', url, body, sig(now), String(now), 's', now))
  assert.ok(!signed('POST', url, `${body} `, sig(now), String(now), 's', now))
  assert.ok(!signed('POST', url, body, sig(now), String(now), 'other', now))
  assert.ok(!signed('POST', url, body, sig(now - 301_000), String(now - 301_000), 's', now))
  for (const [s, t] of [[undefined, undefined], ['', ''], [sig(now), undefined], [sig(now), 'x']]) assert.ok(!signed('POST', url, body, s, t, 's', now))
})
test('our own changes in HubSpot are not taken for an agent’s', () => {
  const e = { eventId: 1, objectId: 7, occurredAt: 1, subscriptionType: 'deal.propertyChange', propertyName: 'dealstage', propertyValue: 'qualifiedtobuy', changeSource: 'CRM_UI' }
  assert.equal(changes([e])[0].what, 'accepted')
  assert.equal(changes([{ ...e, propertyValue: 'contractsent' }])[0].what, 'accepted')
  assert.equal(changes([{ ...e, propertyValue: 'closedlost' }])[0].what, 'lost')
  assert.equal(changes([{ ...e, propertyValue: 'appointmentscheduled' }]).length, 0)
  assert.equal(changes([{ ...e, changeSource: 'INTEGRATION' }, { ...e, subscriptionType: 'contact.creation' }, null]).length, 0)
  for (const junk of [null, {}, 'x', 4]) assert.deepEqual(changes(junk), [])
})
test('nothing a visitor writes becomes HTML in the CRM', () => {
  const html = note({ brief: { wishes: [{ quote: '<img src=x onerror=alert(1)>', feature: null, must: false }] }, message: '<script>1</script>', words: [], homes: [], home: null, starts: null, language: 'ar', source: '<b>', chat_id: null })
  assert.ok(!/<(img|script)/.test(html)); assert.equal(esc(`<a href="'&`), '&#60;a href&#61;&#34;&#39;&#38;'.replace('&#61;', '='))
})
test('WhatsApp webhooks', () => {
  assert.ok(waSigned('x', `sha256=${createHmac('sha256', 's').update('x').digest('hex')}`, 's')); assert.ok(!waSigned('x', undefined, 's'))
  const hook = (m: object, id = '1') => ({ entry: [{ changes: [{ value: { metadata: { phone_number_id: id }, messages: [m] } }] }] })
  assert.deepEqual(parse(hook({ id: 'a', from: '201000000101', type: 'text', text: { body: 'hi' } }), '1'), [{ id: 'a', phone: '+201000000101', text: 'hi' }])
  assert.equal(parse(hook({ id: 'a', from: '201000000101', type: 'audio' }), '1')[0].text, null)
  assert.deepEqual(parse(hook({ id: 'a', from: 'evil', type: 'text' }), '1'), [])
  assert.deepEqual(parse(hook({ id: 'a', from: '201000000101', type: 'text', text: { body: 'hi' } }), 'other'), [])
  for (const junk of [null, {}, { entry: 1 }, { entry: [null, { changes: [null] }] }]) assert.deepEqual(parse(junk, '1'), [])
})
test('a WhatsApp answer stays short', () => {
  const m = { ...home(), about: { ar: [], en: [] }, score: 1, reasons: [] }
  const text = compose({ say: 'Found.', question: { field: 'areas', options: [] }, total: 9, matches: [m, m, m, m] }, 'id', 'en', false)
  assert.equal(text.match(/EGP/g)?.length, 3); assert.ok(text.endsWith('Is there an area you prefer?'))
})
test('numbers and plurals in both languages', () => {
  assert.deepEqual([1, 2, 5, 11].map((n) => homesCount(n, 'ar')), ['بيت واحد', 'بيتين', '5 بيوت', '11 بيت'])
  assert.equal(price(6_250_000, 'en'), '6.25 million EGP'); assert.equal(price(18_500, 'ar'), '18,500 جنيه')
  assert.equal(label('budget', 7e6, 'ar'), 'لحد 7 مليون جنيه'); assert.equal(langOf('hello'), 'en'); assert.equal(langOf('ok يا فندم'), 'ar')
})

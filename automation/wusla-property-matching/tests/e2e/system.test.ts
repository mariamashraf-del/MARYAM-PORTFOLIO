// Whole journeys through the running demo.
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { after, beforeEach, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import pg from 'pg'
import type { ChatState, Slot } from '../../shared/types.ts'

const API = process.env.API!, SIM = process.env.SIM!, env = process.env
const db = new pg.Pool({ connectionString: env.DATABASE_URL, max: 4 })
after(() => db.end())
const q = async (sql: string, v: unknown[] = []) => (await db.query(sql, v)).rows
const post = (url: string, b: unknown, headers = {}) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof b === 'string' ? b : JSON.stringify(b) })
const until = async <T>(what: string, f: () => Promise<T | undefined | false | null>, ms = 15_000): Promise<T> => { for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) { const r = await f(); if (r) return r } throw new Error(`Waited too long for: ${what}`) }
const fault = (f: object = {}) => post(`${SIM}/fault`, f)
beforeEach(async () => { await fault(); await q(`update leads set status = 'lost' where status <> 'lost'`); await q('update viewings set active = false') })

const chat = async () => (await (await post(`${API}/api/chats`, {})).json()).id as string
const say = async (id: string, text: string, lang = 'ar') => (await (await post(`${API}/api/chats/${id}/messages`, { text, lang })).json()) as ChatState
let n = Date.now() % 1e7
const person = (more = {}) => ({ name: 'سها كرم', phone: `0100${String(++n).padStart(7, '0')}`, lang: 'ar', agreed: true, ...more })
const slots = async (home: number) => (await (await fetch(`${API}/api/homes/${home}/slots`)).json()) as Slot[]
const deals = async () => (await (await fetch(`${SIM}/crm`)).json()).deals as any[]
const lead = async (phone: string) => (await q('select * from leads where phone = $1 order by id desc limit 1', [`+2${phone}`]))[0]
const deal = (phone: string, ok: (d: any) => unknown = () => true) => until('the deal in the CRM', async () => (await deals()).find((d) => d.contacts[0]?.phone === `+2${phone}` && d.notes.length && ok(d)))
async function book(text = 'شقة للبيع في المعادي لحد 9 مليون') {
  const id = await chat(), s = await say(id, text), home = s.matches[0].id, p = person(), free = await slots(home)
  const r = await post(`${API}/api/chats/${id}/viewings`, { ...p, home, starts: free[0].starts, agent: free[0].agent })
  assert.equal(r.status, 201)
  return { id, home, p, slot: free[0] }
}

test('firm wishes are kept in every result, soft ones are explained', async () => {
  const s = await say(await chat(), 'عايزة شقة 3 اوض في المعادي أو مصر الجديدة لحد 8 مليون، مش دور أرضي، قريبة من مدرسة')
  assert.ok(s.total > 0)
  for (const m of s.matches) {
    assert.ok(['maadi', 'heliopolis'].includes(m.area) && m.type === 'apartment' && m.bedrooms >= 3 && m.price <= 8e6 && m.floor !== 0 && m.purpose === 'buy', m.ref)
    const r = m.reasons.find((r) => r.kind === 'feature')!
    assert.equal(r.ok, m.features.includes('school'))
    if (r.ok) assert.ok(m.about.ar.includes(r.text!), 'the reason is a sentence of the home itself')
  }
})
test('a conversation narrows down, and every step can be undone', async () => {
  const id = await chat()
  let s = await say(id, 'شقة في زايد')
  const first = s.total
  assert.equal(s.turns.at(-1)!.question!.field, 'purpose')
  const option = s.turns.at(-1)!.question!.options.find((o) => o.value === 'rent')!
  s = await (await post(`${API}/api/chats/${id}/answers`, { field: 'purpose', value: 'rent' })).json()
  assert.equal(s.total, option.count, 'the number on the button is true')
  s = await say(id, 'وكمان أكتوبر')
  assert.deepEqual(s.brief.areas, ['zayed', 'october'])
  s = await (await post(`${API}/api/chats/${id}/remove`, { field: 'areas', value: 'october' })).json()
  s = await (await post(`${API}/api/chats/${id}/remove`, { field: 'purpose' })).json()
  assert.equal(s.total, first)
})
test('if nothing fits, the suggested change really opens something', async () => {
  const id = await chat()
  const s = await say(id, 'فيلا في زايد لحد 2 مليون')
  assert.equal(s.total, 0)
  const r = s.relax.find((r) => r.field === 'budget')!
  const after = (await (await post(`${API}/api/chats/${id}/answers`, { field: 'budget', value: String(r.to) })).json()) as ChatState
  assert.equal(after.total, r.gives); assert.ok(after.total > 0)
})
test('a booked viewing reaches the CRM with everything the agent needs', async () => {
  const { p, slot } = await book()
  const d = await deal(p.phone)
  assert.equal(d.hubspot_owner_id, (await q('select crm_owner_id o from agents where id = $1', [slot.agent]))[0].o)
  assert.match(d.notes[0], /معاينة/); assert.match(d.notes[0], /شقة للبيع في المعادي/); assert.equal(d.contacts[0].firstname, 'سها كرم')
})
test('twelve buyers want the same hour: one gets it', async () => {
  const s = await say(await chat(), 'شقة للبيع في مدينة نصر'), home = s.matches[0].id, slot = (await slots(home))[0]
  const ids = await Promise.all(Array.from({ length: 12 }, chat))
  const r = await Promise.all(ids.map((id) => post(`${API}/api/chats/${id}/viewings`, { ...person(), home, starts: slot.starts, agent: slot.agent })))
  assert.deepEqual([201, 409].map((c) => r.filter((x) => x.status === c).length), [1, 11])
  assert.equal((await q('select 1 from viewings where home_id = $1 and active', [home])).length, 1)
})
test('pressing twice books once', async () => {
  const id = await chat(), s = await say(id, 'شقة للبيع في المعادي'), home = s.matches[0].id, slot = (await slots(home))[0], p = person()
  const r = await Promise.all([1, 2, 3].map(() => post(`${API}/api/chats/${id}/viewings`, { ...p, home, starts: slot.starts, agent: slot.agent })))
  assert.ok(r.every((x) => x.status === 201))
  assert.equal((await q('select 1 from leads where phone = $1', [`+2${p.phone}`])).length, 1)
})
test('thirty leads at once are shared out fairly', async () => {
  const ids = await Promise.all(Array.from({ length: 30 }, chat))
  await Promise.all(ids.map((id) => post(`${API}/api/chats/${id}/callbacks`, person())))
  const load = (await q(`select count(*)::int n from leads where status = 'offered' group by agent_id`)).map((r) => r.n)
  assert.ok(load.length === 6 && Math.max(...load) - Math.min(...load) <= 1, String(load))
})
test('an agent accepts in the CRM, and the lead stays there', async () => {
  const { p } = await book()
  const d = await deal(p.phone)
  await post(`${SIM}/crm/deals/${d.id}`, { property: 'dealstage', value: 'qualifiedtobuy' })
  const l = await lead(p.phone)
  assert.equal(l.status, 'accepted')
  await q(`update jobs set run_at = now() where kind = 'pass_on' and (payload->>'lead')::int = $1`, [l.id])
  await until('the timer', async () => !(await q(`select 1 from jobs where kind = 'pass_on' and (payload->>'lead')::int = $1 and done_at is null`, [l.id])).length)
  assert.equal((await lead(p.phone)).agent_id, l.agent_id)
})
test('nobody reacts: the lead goes on to others, each once, and then to the team', async () => {
  const id = await chat(), p = person()
  await post(`${API}/api/chats/${id}/callbacks`, p)
  for (let i = 0; i < 6; i++) {
    const l = await lead(p.phone)
    assert.equal(l.passed_by.length, i)
    await q(`update leads set accept_by = now() where id = $1`, [l.id])
    await q(`update jobs set run_at = now() where kind = 'pass_on' and done_at is null and (payload->>'lead')::int = $1`, [l.id])
    await until('the next agent', async () => (await lead(p.phone)).passed_by.length === i + 1)
  }
  const l = await lead(p.phone)
  assert.equal(l.status, 'unassigned'); assert.equal(new Set(l.passed_by).size, 6)
  await deal(p.phone, (d) => d.hubspot_owner_id === '')
  assert.equal((await deals()).filter((d) => d.contacts[0]?.phone === `+2${p.phone}`).length, 1)
})
test('a manager moves a lead in the CRM, and a lost lead frees its time', async () => {
  const { p, home, slot } = await book()
  const d = await deal(p.phone)
  const other = (await q('select id, crm_owner_id from agents where id <> $1 order by id limit 1', [slot.agent]))[0]
  await post(`${SIM}/crm/deals/${d.id}`, { property: 'hubspot_owner_id', value: other.crm_owner_id })
  assert.equal((await lead(p.phone)).agent_id, other.id)
  assert.ok(!(await slots(home)).some((s) => s.starts === slot.starts))
  await post(`${SIM}/crm/deals/${d.id}`, { property: 'dealstage', value: 'closedlost' })
  assert.ok((await slots(home)).some((s) => s.starts === slot.starts))
})
test('the CRM is down for a while: nothing is lost and nothing is doubled', async () => {
  await fault({ crm: 4 })
  const { p } = await book()
  await deal(p.phone)
  const mine = (await deals()).filter((d) => d.contacts[0]?.phone === `+2${p.phone}`)
  assert.equal(mine.length, 1); assert.equal(mine[0].notes.length, 1)
})
test('the CRM refuses for good: the lead stays safe here, and the health page says so', async () => {
  await fault({ crm: 1, crm_status: 400 })
  const { p } = await book()
  await until('giving up', async () => (await (await fetch(`${API}/healthz`)).json()).given_up > 0)
  assert.equal((await lead(p.phone)).status, 'offered')
})
test('forged, changed and old webhooks are refused', async () => {
  const b = '[]', t = String(Date.now()), url = `${env.PUBLIC_URL}/hooks/hubspot`
  const sig = (time: string, secret = env.HUBSPOT_CLIENT_SECRET!) => createHmac('sha256', secret).update(`POST${url}${b}${time}`).digest('base64')
  const go = (s: string, time: string, body = b) => post(`${API}/hooks/hubspot`, body, { 'X-HubSpot-Signature-v3': s, 'X-HubSpot-Request-Timestamp': time }).then((r) => r.status)
  const old = String(Date.now() - 400_000)
  assert.deepEqual([await go(sig(t), t), await go(sig(t, 'x'), t), await go(sig(t), t, '[{}]'), await go(sig(old), old)], [204, 401, 401, 401])
  assert.equal((await post(`${API}/hooks/portal`, {})).status, 401); assert.equal((await post(`${API}/hooks/whatsapp`, {})).status, 401)
})
test('a portal lead is read, matched and given to an agent, once', async () => {
  const phone = person().phone, id = `p${phone}`, ref = (await q(`select ref from homes where area = 'maadi' and purpose = 'rent' limit 1`))[0].ref
  const b = { id, name: 'لبنى عوض', phone, ref, message: 'مهتمة، وعايزاها قريبة من المترو لحد 30 ألف <b>x</b>' }
  const r = await Promise.all([1, 2, 3].map(() => post(`${SIM}/portal`, b).then((x) => x.json())))
  assert.ok(r.every((x) => x.status === 202))
  const d = await deal(phone)
  const l = await lead(phone)
  assert.equal(l.brief.budget, 30_000); assert.equal(l.brief.wishes[0].feature, 'metro'); assert.ok(l.home_id)
  assert.ok(!d.notes[0].includes('<b>x</b>'))
  assert.equal((await q('select 1 from leads where external_id = $1', [id])).length, 1)
  assert.equal((await (await post(`${SIM}/portal`, { ...b, id: 'bad', phone: '123' })).json()).status, 422)
})
test('the same buyer from two places gets the same agent', async () => {
  const p = person()
  await post(`${API}/api/chats/${await chat()}/callbacks`, p)
  const a = (await lead(p.phone)).agent_id
  await post(`${SIM}/portal`, { id: `t${p.phone}`, name: 'x', phone: p.phone, message: 'شقة' })
  await until('the second lead', async () => (await q('select 1 from leads where phone = $1', [`+2${p.phone}`])).length === 2)
  assert.equal((await lead(p.phone)).agent_id, a)
})
const phone = async (num: string) => (await (await fetch(`${SIM}/phone?number=${encodeURIComponent(num)}`)).json()) as any[]
test('WhatsApp: a conversation with memory, one answer for each message', async () => {
  const number = `+2${person().phone}`, id = `wamid.t${n}`
  await Promise.all([1, 2, 3].map(() => post(`${SIM}/phone`, { number, text: 'شقة ايجار في المعادي', id })))
  await until('the answer', async () => (await phone(number)).some((m) => m.from === 'wusla'))
  await post(`${SIM}/phone`, { number, text: 'لحد 25 ألف' })
  const all = await until('two answers', async () => { const m = (await phone(number)).filter((m) => m.from === 'wusla'); return m.length === 2 && m })
  assert.match(all[1].body, /المعادي/); await sleep(600)
  assert.equal((await phone(number)).filter((m) => m.from === 'wusla').length, 2)
  const s = (await (await fetch(`${API}/api/chats/${/chat=([\w-]+)/.exec(all[1].body)![1]}`)).json()) as ChatState
  assert.deepEqual([s.brief.areas, s.brief.budget, s.brief.purpose], [['maadi'], 25_000, 'rent'])
})
test('WhatsApp is down for a while: the answer still comes, once', async () => {
  await fault({ whatsapp: 2 })
  const number = `+2${person().phone}`
  await post(`${SIM}/phone`, { number, text: 'شقة في زايد' })
  await until('the answer', async () => (await phone(number)).some((m) => m.from === 'wusla'))
  await post(`${SIM}/phone`, { number })
  const all = await until('the answer to a voice message', async () => { const m = (await phone(number)).filter((m) => m.from === 'wusla'); return m.length >= 2 && m })
  assert.equal(all.length, 2); assert.match(all[1].body, /written messages/)
})
test('without AI, plain words still work, and the page says that something may be missing', async () => {
  for (const ai of ['down', 'nonsense']) {
    await fault({ ai })
    const s = await say(await chat(), 'شقة في المعادي لحد 6 مليون جنب مدرسة')
    assert.equal(s.brief.budget, 6e6); assert.equal(s.brief.wishes![0].feature, 'school'); assert.ok(s.total > 0)
    assert.match(s.turns.at(-1)!.say!, /ماتفهمتش/)
  }
})
test('an AI that invents wishes and budgets changes nothing', async () => {
  await fault({ ai: 'invents' })
  const s = await say(await chat(), 'شقة في المعادي لحد 6 مليون')
  assert.equal(s.brief.budget, 6e6); assert.equal(s.brief.wishes, undefined)
})
test('a question for a person is passed on, not answered', async () => {
  const s = await say(await chat(), 'العمولة كام؟ ينفع أكلم حد؟')
  assert.match(s.turns.at(-1)!.say!, /رقمك/)
})
test('bad input gets a clear no', async () => {
  const id = await chat(), home = (await q('select id from homes limit 1'))[0].id, starts = new Date(Date.now() + 864e5).toISOString()
  const codes = await Promise.all([
    post(`${API}/api/chats/${id}/messages`, { text: '', lang: 'ar' }), post(`${API}/api/chats/${id}/messages`, 'not json'), post(`${API}/api/chats/nope/messages`, { text: 'x', lang: 'ar' }), post(`${API}/api/chats/00000000-0000-4000-8000-000000000000/messages`, { text: 'x', lang: 'ar' }),
    post(`${API}/api/chats/${id}/answers`, { field: 'budget', value: '-5' }), post(`${API}/api/chats/${id}/answers`, { field: 'areas', value: 'paris' }), post(`${API}/api/chats/${id}/callbacks`, person({ phone: '123' })), post(`${API}/api/chats/${id}/callbacks`, person({ agreed: false })),
    post(`${API}/api/chats/${id}/viewings`, { ...person(), home, starts, agent: 1 }), fetch(`${API}/api/homes/x/slots`), post(`${API}/api/chats/${id}/messages`, { text: 'x'.repeat(601), lang: 'ar' }),
  ])
  assert.deepEqual(codes.map((r) => r.status), [422, 422, 404, 404, 422, 422, 422, 422, 409, 404, 422])
})
test('two messages at the same moment are both remembered', async () => {
  const id = await chat()
  await Promise.all([say(id, 'المعادي'), say(id, 'لحد 6 مليون'), say(id, '3 اوض')])
  const s = (await (await fetch(`${API}/api/chats/${id}`)).json()) as ChatState
  assert.deepEqual([s.brief.areas, s.brief.budget, s.brief.bedrooms], [['maadi'], 6e6, 3])
})
test('the script for HubSpot can run twice', async () => {
  const { execFileSync } = await import('node:child_process')
  for (let i = 0; i < 2; i++) assert.match(execFileSync('node', ['scripts/hubspot-properties.ts'], { encoding: 'utf8' }), /wusla_phone: .*\n?wusla_lead: /)
})
test('the application may not rewrite history', async () => {
  await assert.rejects(q(`update lead_events set what = 'x'`), /permission denied/); await assert.rejects(q('delete from leads'), /permission denied/); await assert.rejects(q('drop table homes'), /must be owner/)
})

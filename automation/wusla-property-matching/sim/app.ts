// A stand-in for HubSpot, WhatsApp, a property portal and an AI service. For the demo and the tests only.
import { createHmac } from 'node:crypto'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { type Context, Hono } from 'hono'
import { obvious } from '../server/obvious.ts'

const env = process.env
const WUSLA = env.WUSLA_URL!, PUBLIC = env.PUBLIC_URL || 'http://localhost:8200'
type Rec = { id: string; props: Record<string, string>; links: string[] }
const crm = { contacts: new Map<string, Rec>(), deals: new Map<string, Rec>(), notes: new Map<string, Rec>() }
const owners = [['5001', 'هالة منير'], ['5002', 'شادي رزق'], ['5003', 'نيفين طه'], ['5004', 'باهر صدقي'], ['5005', 'ياسر بدران'], ['5006', 'ريم وجدي']]
const chats: { phone: string; from: 'person' | 'wusla'; body: string; id: string }[] = []
let fault = { crm: 0, crm_status: 503, ai: '', whatsapp: 0 }
let next = Date.now() % 1e9
const calls: string[] = []

const app = new Hono()
const sent = async (c: Context): Promise<any> => c.req.json().catch(() => ({}))

// ---- HubSpot ----
const hs = new Hono()
hs.use(async (c, go) => {
  if (c.req.header('authorization') !== `Bearer ${env.HUBSPOT_TOKEN}`) return c.json({ status: 'error', message: 'Authentication credentials not found.' }, 401)
  calls.push(`${c.req.method} ${new URL(c.req.url).pathname.replace('/hubspot', '')}`)
  if (fault.crm > 0) { fault.crm--; return c.json({ status: 'error', message: 'simulated' }, fault.crm_status as 503) }
  await go()
})
hs.post('/crm/v3/objects/:type{contacts|deals}/batch/upsert', async (c) => {
  const type = c.req.param('type') as 'contacts' | 'deals'
  const results = (await sent(c)).inputs.map((i: any) => {
    let r = [...crm[type].values()].find((x) => x.props[i.idProperty] === i.id)
    const isNew = !r
    if (!r) { r = { id: String(++next), props: {}, links: [] }; crm[type].set(r.id, r) }
    Object.assign(r.props, i.properties)
    return { id: r.id, new: isNew, properties: r.props }
  })
  return c.json({ status: 'COMPLETE', results })
})
const properties = new Set<string>()
hs.post('/crm/v3/properties/:type', async (c) => { const p = await sent(c), k = `${c.req.param('type')}/${p.name}`; if (properties.has(k)) return c.json({ status: 'error', category: 'OBJECT_ALREADY_EXISTS' }, 409); properties.add(k); return c.json(p, 201) })
hs.post('/crm/v3/objects/notes', async (c) => { const r = { id: String(++next), props: (await sent(c)).properties, links: [] }; crm.notes.set(r.id, r); return c.json({ id: r.id, properties: r.props }, 201) })
hs.put('/crm/v4/objects/:a/:aid/associations/default/:b/:bid', (c) => {
  const p = c.req.param()
  const [x, y] = [(crm as any)[p.a]?.get(p.aid), (crm as any)[p.b]?.get(p.bid)]
  if (!x || !y) return c.json({ status: 'error', message: 'Not found' }, 404)
  x.links.push(`${p.b}/${p.bid}`); y.links.push(`${p.a}/${p.aid}`)
  return c.json({ status: 'COMPLETE', results: [] })
})
app.route('/hubspot', hs)

async function tell(deal: string, propertyName: string, propertyValue: string, extra: object = {}) {
  const body = JSON.stringify([{ eventId: ++next, subscriptionId: 1, portalId: 1, appId: 1, occurredAt: Date.now(), subscriptionType: 'deal.propertyChange', attemptNumber: 0, objectId: Number(deal), propertyName, propertyValue, changeSource: 'CRM_UI', ...extra }])
  const t = String(Date.now())
  const r = await fetch(`${WUSLA}/hooks/hubspot`, { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-HubSpot-Request-Timestamp': t, 'X-HubSpot-Signature-v3': createHmac('sha256', env.HUBSPOT_CLIENT_SECRET!).update(`POST${PUBLIC}/hooks/hubspot${body}${t}`).digest('base64') } })
  if (!r.ok) console.log('Wusla refused a HubSpot event:', r.status)
  return r.status
}
app.post('/crm/deals/:id', async (c) => {
  const d = crm.deals.get(c.req.param('id'))
  const b = await sent(c)
  if (!d) return c.json({ error: 'not_found' }, 404)
  d.props[b.property] = b.value
  return c.json({ status: await tell(d.id, b.property, b.value, b.extra) })
})
app.get('/crm', (c) => c.json({
  owners,
  deals: [...crm.deals.values()].reverse().map((d) => {
    const of = (t: string) => [...new Set(d.links)].filter((l) => l.startsWith(t)).map((l) => (crm as any)[t].get(l.split('/')[1]) as Rec)
    return { id: d.id, ...d.props, contacts: of('contacts').map((x) => x.props), notes: of('notes').map((x) => x.props.hs_note_body) }
  }),
}))

// ---- WhatsApp ----
app.post('/whatsapp/:phone/messages', async (c) => {
  if (c.req.header('authorization') !== `Bearer ${env.WHATSAPP_TOKEN}`) return c.json({ error: {} }, 401)
  if (fault.whatsapp > 0) { fault.whatsapp--; return c.json({ error: { message: 'simulated' } }, 500) }
  const b = await sent(c)
  const id = `wamid.out${++next}`
  chats.push({ phone: `+${b.to}`, from: 'wusla', body: b.text.body, id })
  return c.json({ messaging_product: 'whatsapp', messages: [{ id }] })
})
app.get('/phone', (c) => c.json(chats.filter((m) => m.phone === c.req.query('number'))))
app.post('/phone', async (c) => {
  const b = await sent(c)
  const id = b.id ?? `wamid.in${++next}`
  if (b.text) chats.push({ phone: b.number, from: 'person', body: b.text, id })
  const body = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: env.WHATSAPP_PHONE_ID }, messages: [{ id, from: b.number.slice(1), timestamp: '1', type: b.text ? 'text' : 'audio', ...(b.text ? { text: { body: b.text } } : {}) }] } }] }] })
  const r = await fetch(`${WUSLA}/hooks/whatsapp`, { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': `sha256=${createHmac('sha256', env.WHATSAPP_APP_SECRET!).update(body).digest('hex')}` } })
  return c.json({ status: r.status })
})

// ---- a property portal ----
app.post('/portal', async (c) => {
  const body = JSON.stringify({ source: 'portal', id: String(++next), ...(await sent(c)) })
  const t = String(Math.floor(Date.now() / 1000))
  const r = await fetch(`${WUSLA}/hooks/portal`, { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Timestamp': t, 'X-Signature': `sha256=${createHmac('sha256', env.PORTAL_SECRET!).update(`${t}.${body}`).digest('hex')}` } })
  return c.json({ status: r.status, body: await r.text() })
})

// ---- AI ----
app.post('/ai/chat/completions', async (c) => {
  const b = await sent(c)
  const text: string = JSON.parse(b.messages.at(-1).content).text
  if (fault.ai === 'down') return c.json({}, 503)
  const good = obvious(text) // adds nothing that Wusla doesn't read by itself
  const content = fault.ai === 'nonsense' ? 'Sure! Here is what I found:' : fault.ai === 'invents' ? JSON.stringify({ intent: 'search', wishes: [{ quote: 'حمام سباحة', feature: 'pool', must: true }, { quote: 'up to 99 million', feature: null, must: true }] }) : JSON.stringify(good)
  return c.json({ choices: [{ message: { role: 'assistant', content } }] })
})

app.post('/fault', async (c) => { fault = { crm: 0, crm_status: 503, ai: '', whatsapp: 0, ...(await sent(c)) }; return c.json(fault) })
app.get('/calls', (c) => c.json(calls))
app.use('*', serveStatic({ root: './sim/public' }))
serve({ fetch: app.fetch, port: Number(env.PORT || 8000) })

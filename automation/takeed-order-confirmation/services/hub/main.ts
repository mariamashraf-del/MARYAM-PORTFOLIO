// The hub: the only part of Takeed that the internet can reach.
// It checks who is calling, stores the event, answers at once and wakes n8n. It also serves the office page.
import { createHmac, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { env, HttpError, log, same, serve, shortPhone, sign, type Call, type Route } from '../shared/http.ts'
import { courierUpdate, officeAction, readOrder, readWhatsApp, type Incoming } from './events.ts'

const secrets = { shop: env('SHOP_SECRET'), whatsapp: env('WHATSAPP_APP_SECRET'), verify: env('WHATSAPP_VERIFY_TOKEN'), courier: env('COURIER_SECRET'), flow: env('FLOW_KEY'), password: env('OFFICE_PASSWORD'), session: env('SESSION_SECRET') }
const phoneId = env('WHATSAPP_PHONE_ID')
const flowUrl = env('FLOW_URL', 'http://n8n:5678/webhook/takeed-inbox')
const keepDays = Number(env('KEEP_DAYS', '180'))
const db = new pg.Pool({ connectionString: env('DATABASE_URL'), max: 8, options: '-c search_path=takeed -c statement_timeout=10000' })
db.on('error', (e) => log('error', 'Database connection lost', { error: e.message }))

const settings = {
  shop_name: { ar: env('SHOP_NAME_AR', 'بيت ورد'), en: env('SHOP_NAME_EN', 'Beit Ward') }, support_phone: env('SUPPORT_PHONE', '16000'), time_zone: env('TIME_ZONE', 'Africa/Cairo'),
  currency_ar: { EGP: 'جنيه', SAR: 'ريال', AED: 'درهم', KWD: 'دينار', QAR: 'ريال' },
  high_value: Number(env('HIGH_VALUE', '3000')), low_risk: 15, high_risk: 60, min_confidence: 0.6,
  remind_after: Number(env('REMIND_AFTER_MINUTES', '180')), max_reminders: 2, quiet_from: 22, quiet_to: 9, max_postpone: 14, retry_seconds: Number(env('RETRY_SECONDS', '30')),
  ai_url: env('AI_URL'), ai_model: env('AI_MODEL'), whatsapp_url: env('WHATSAPP_URL'), whatsapp_phone_id: phoneId, courier_url: env('COURIER_URL'),
}

/* ---- Waking n8n ---- */
let waking = false
async function wake() {
  if (waking) return
  waking = true
  try {
    const r = await fetch(flowUrl, { method: 'POST', headers: { 'X-Takeed-Key': secrets.flow }, signal: AbortSignal.timeout(5000) })
    if (!r.ok) log('warn', 'n8n did not accept the call', { status: r.status })
  } catch (e) { log('warn', 'n8n is not reachable. Events are stored and will be handled later.', { error: (e as Error).message }) } finally { waking = false }
}
async function store(events: Incoming[]) {
  let added = 0
  for (const e of events) {
    const { rows } = await db.query<{ id: string | null }>('select add_event($1, $2, $3, $4) as id', [e.source, e.id, e.lane, e.payload])
    if (rows[0].id) added++
    log('info', rows[0].id ? 'Event stored' : 'Event was already here', { source: e.source, kind: e.payload.kind, id: e.id, customer: shortPhone(e.lane) })
  }
  if (added) void wake()
  return added
}

/* ---- Calls from the shop, WhatsApp and the courier ---- */
const head = (c: Call, name: string) => c.req.headers[name] as string | undefined
/** Checks a signature over "time.body", so that an old call can't be sent again later. */
function signed(c: Call, name: string, secret: string) {
  const time = head(c, 'x-timestamp') ?? ''
  if (!/^\d{10}$/.test(time) || Math.abs(Date.now() / 1000 - Number(time)) > 300 || !same(head(c, name), sign(secret, `${time}.${c.raw.toString('utf8')}`))) {
    log('warn', 'Call with a wrong signature', { path: c.url.pathname })
    throw new HttpError(401, 'The signature is wrong or too old.')
  }
}
const hooks: Route[] = [
  ['POST', /^\/hooks\/shop$/, async (c) => {
    signed(c, 'x-shop-signature', secrets.shop)
    const r = readOrder(c.json())
    if (!r.ok) { log('warn', 'Order was not valid', { error: r.error }); throw new HttpError(422, r.error) }
    return { stored: await store([r.event]) }
  }],
  ['GET', /^\/hooks\/whatsapp$/, (c) => {
    const q = c.url.searchParams
    if (q.get('hub.mode') !== 'subscribe' || !same(q.get('hub.verify_token') ?? '', secrets.verify)) throw new HttpError(403, 'The verify token is wrong.')
    return (q.get('hub.challenge') ?? '').replace(/[^\w-]/g, '')
  }],
  ['POST', /^\/hooks\/whatsapp$/, async (c) => {
    if (!same(head(c, 'x-hub-signature-256'), sign(secrets.whatsapp, c.raw))) { log('warn', 'Call with a wrong signature', { path: c.url.pathname }); throw new HttpError(401, 'The signature is wrong.') }
    return { stored: await store(readWhatsApp(c.json(), phoneId)) }
  }],
  ['POST', /^\/hooks\/courier$/, async (c) => {
    signed(c, 'x-courier-signature', secrets.courier)
    const r = courierUpdate.safeParse(c.json())
    if (!r.success) throw new HttpError(422, 'The update is not valid.')
    const { rows } = await db.query<{ phone: string }>('select c.phone from orders o join customers c on c.id = o.customer_id where o.tracking = $1', [r.data.tracking_number])
    if (!rows[0]) throw new HttpError(404, 'There is no shipment with this number.')
    return { stored: await store([{ source: 'courier', id: r.data.event_id, lane: rows[0].phone, payload: { kind: 'courier', tracking: r.data.tracking_number, status: r.data.status } }]) }
  }],
]

/* ---- The office ---- */
const mac = (v: string) => createHmac('sha256', secrets.session).update(v).digest('base64url')
const tries = new Map<string, number[]>()
function person(c: Call) {
  const [name, until, seal] = (/(?:^|; )takeed=([^;]+)/.exec(head(c, 'cookie') ?? '')?.[1] ?? '').split('.')
  if (!seal || !same(seal, mac(`${name}.${until}`)) || Number(until) < Date.now()) throw new HttpError(401, 'Please sign in.')
  // Browsers can't add this header across sites, which stops forged requests.
  if (c.req.method !== 'GET' && head(c, 'x-requested-with') !== 'takeed') throw new HttpError(403, 'This request did not come from the office page.')
  return Buffer.from(name, 'base64url').toString('utf8')
}
const office: Route[] = [
  ['POST', /^\/api\/login$/, (c) => {
    const ip = c.req.socket.remoteAddress ?? ''
    const recent = (tries.get(ip) ?? []).filter((t) => t > Date.now() - 60_000)
    if (recent.length >= 8) throw new HttpError(429, 'Too many tries. Wait a minute.')
    const { name, password } = c.json() as { name?: unknown; password?: unknown }
    const who = typeof name === 'string' ? name.trim().slice(0, 40) : ''
    if (!who) throw new HttpError(422, 'Enter your name.')
    if (typeof password !== 'string' || !same(mac(password), mac(secrets.password))) { tries.set(ip, [...recent, Date.now()]); throw new HttpError(401, 'The password is wrong.') }
    const value = `${Buffer.from(who).toString('base64url')}.${Date.now() + 12 * 3_600_000}`
    c.res.setHeader('Set-Cookie', `takeed=${value}.${mac(value)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${process.env.HTTPS === 'true' ? '; Secure' : ''}`)
    return { name: who }
  }],
  ['POST', /^\/api\/logout$/, (c) => { c.res.setHeader('Set-Cookie', 'takeed=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0') }],
  ['GET', /^\/api\/me$/, (c) => { try { return { name: person(c) } } catch { return { name: null } } }],
  ['GET', /^\/api\/orders$/, async (c) => {
    const name = person(c)
    const [orders, counts, failed, errors] = await Promise.all([
      db.query(`select o.id, o.shop_order_id, o.status, o.payment, o.total::float8, o.currency, o.risk_band, o.risk_score, o.review_reason, o.deliver_on::text, o.next_action_at, o.updated_at, o.created_at, c.name
                from orders o join customers c on c.id = o.customer_id order by o.updated_at desc limit 200`),
      db.query('select status, count(*)::int as n from orders group by status'),
      db.query(`select id, source, payload ->> 'kind' as kind, last_error, finished_at from inbox where status = 'failed' and not handed_over order by id desc limit 20`),
      db.query(`select workflow, node, message, at from workflow_errors where at > now() - interval '1 day' order by id desc limit 20`),
    ])
    const { rows: [queue] } = await db.query(`select count(*)::int as waiting, coalesce(extract(epoch from now() - min(received_at)), 0)::int as oldest from inbox where status in ('pending', 'working')`)
    return { name, orders: orders.rows, counts: Object.fromEntries(counts.rows.map((r) => [r.status, r.n])), failed: failed.rows, errors: errors.rows, queue, ai: settings.ai_model }
  }],
  ['GET', /^\/api\/orders\/(\d{1,15})$/, async (c) => {
    person(c)
    const id = c.params[0]
    const [order, messages, events] = await Promise.all([
      db.query(`select o.*, o.total::float8 as total, o.deliver_on::text as deliver_on, to_jsonb(c) as customer from orders o join customers c on c.id = o.customer_id where o.id = $1`, [id]),
      db.query('select id, direction, kind, body, status, reading, created_at from messages where order_id = $1 order by id', [id]),
      db.query('select id, actor, what, detail, at from order_events where order_id = $1 order by id', [id]),
    ])
    if (!order.rows[0]) throw new HttpError(404, 'There is no such order.')
    return { order: order.rows[0], messages: messages.rows, events: events.rows }
  }],
  ['POST', /^\/api\/orders\/(\d{1,15})\/actions$/, async (c) => {
    const by = person(c)
    const r = officeAction.safeParse(c.json())
    if (!r.success) throw new HttpError(422, r.error.issues[0].message)
    const { rows: [o] } = await db.query<{ phone: string; address_missing: string[] }>('select c.phone, o.address_missing from orders o join customers c on c.id = o.customer_id where o.id = $1', [c.params[0]])
    if (!o) throw new HttpError(404, 'There is no such order.')
    if (r.data.action === 'approve' && o.address_missing.length && !r.data.address) throw new HttpError(422, 'Complete the address first.')
    await store([{ source: 'office', id: randomUUID(), lane: o.phone, payload: { kind: 'office', order_id: Number(c.params[0]), by, ...r.data } }])
  }],
  ['POST', /^\/api\/events\/(\d{1,15})\/retry$/, async (c) => {
    const by = person(c)
    const r = await db.query(`update inbox set status = 'pending', attempts = 0, available_at = now() where id = $1 and status = 'failed'`, [c.params[0]])
    if (!r.rowCount) throw new HttpError(409, 'This event is not waiting for a retry.')
    log('info', 'Event tried again by hand', { event: c.params[0], by })
    void wake()
  }],
  ['GET', /^\/health$/, async () => { await db.query('select 1'); return { ok: true } }],
]

for (const [key, value] of Object.entries(settings)) await db.query('insert into settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value', [key, JSON.stringify(value)])


serve(Number(env('PORT', '8090')), [...hooks, ...office], fileURLToPath(new URL('./public', import.meta.url)))

// Wakes n8n for retries and timers. n8n also looks by itself once a minute, in case the hub is down.
setInterval(async () => {
  try {
    const { rows } = await db.query(`select exists (select 1 from inbox where status = 'pending' and available_at <= now()) or exists (select 1 from orders where next_action_at <= now() and next_action_at > now() - interval '1 minute') as due`)
    if (rows[0].due) await wake()
  } catch (e) { log('warn', 'Could not look for waiting events', { error: (e as Error).message }) }
}, 3000).unref()
setInterval(async () => {
  try {
    const { rows } = await db.query<{ n: number }>('select forget_old_customers($1) as n', [keepDays])
    if (rows[0].n) log('info', 'Removed personal data of old customers', { customers: rows[0].n })
  } catch (e) { log('warn', 'Could not remove old personal data', { error: (e as Error).message }) }
}, 6 * 3_600_000).unref()

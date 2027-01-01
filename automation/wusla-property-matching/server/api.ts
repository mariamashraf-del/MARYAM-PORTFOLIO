import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { secureHeaders } from 'hono/secure-headers'
import { z } from 'zod'
import { Answer, AREAS, type Field, type Lang, NewCallback, NewMessage, NewViewing, Remove, TYPES } from '../shared/types.ts'
import { config } from './config.ts'
import { changes, signed as hubspotSigned } from './crm.ts'
import { enqueue, log, migrate, pool, tx } from './db.ts'
import { fill } from './demo.ts'
import { hmac, same } from './http.ts'
import { askCallback, bookViewing, changed, slots, Taken } from './leads.ts'
import { answer, message, newChat, NotFound, remove, state } from './talk.ts'
import { phone } from './text.ts'
import { parse, signed as whatsappSigned } from './whatsapp.ts'

const fail = (c: Context, status: 400 | 401 | 404 | 409 | 422 | 429, error: string) => c.json({ error }, status)
class Bad extends Error {}
async function body<T extends z.ZodType>(c: Context, shape: T): Promise<z.infer<T>> {
  const r = shape.safeParse(await c.req.json().catch(() => null))
  if (!r.success) throw new Bad(r.error.issues[0]?.path.join('.') || 'body')
  return r.data
}
const lang = (c: Context): Lang => (c.req.query('lang') === 'en' ? 'en' : 'ar')
const chatId = (c: Context) => { const id = c.req.param('id') ?? ''; if (!z.uuid().safeParse(id).success) throw new NotFound(); return id }

/** So many requests in five minutes for each address. Every message costs an AI call. */
const seen = new Map<string, { n: number; until: number }>()
const limit = (name: string, max: number) => async (c: Context, next: () => Promise<void>) => {
  const ip = (c.env as any)?.incoming?.socket?.remoteAddress ?? ''
  const who = `${name}:${process.env.TRUST_PROXY === '1' ? (c.req.header('x-forwarded-for')?.split(',').pop()?.trim() ?? ip) : ip}`
  const now = Date.now()
  if (seen.size > 20_000) for (const [k, v] of seen) if (v.until < now) seen.delete(k)
  const s = seen.get(who)
  if (!s || s.until < now) seen.set(who, { n: 1, until: now + 300_000 })
  else if (++s.n > max * (config.demo ? 20 : 1)) { c.header('Retry-After', String(Math.ceil((s.until - now) / 1000))); return fail(c, 429, 'too_many') }
  await next()
}

export const app = new Hono()
app.use(secureHeaders({ contentSecurityPolicy: { defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:'], frameAncestors: ["'none'"] }, referrerPolicy: 'no-referrer' }))
app.use(bodyLimit({ maxSize: 200_000 }))
app.onError((e, c) => {
  if (e instanceof Bad) return fail(c, 422, e.message)
  if (e instanceof NotFound) return fail(c, 404, 'not_found')
  if (e instanceof Taken) return fail(c, 409, 'taken')
  log('unexpected', { error: e.message })
  return c.json({ error: 'unexpected' }, 500)
})

app.get('/healthz', async (c) => {
  const r = (await pool.query(`select count(*) filter (where done_at is null and run_at < now() - interval '5 minutes')::int as late, count(*) filter (where error is not null and done_at > now() - interval '1 day')::int as given_up from jobs`)).rows[0]
  return c.json({ ok: true, ...r })
})
const chats = new Hono()
chats.post('/', limit('chat', 20), async (c) => c.json({ id: await newChat() }, 201))
chats.get('/:id', async (c) => c.json(await state(chatId(c), lang(c))))
chats.post('/:id/messages', limit('message', 40), async (c) => { const m = await body(c, NewMessage); await message(chatId(c), m.text, m.lang); return c.json(await state(chatId(c), m.lang)) })
chats.post('/:id/answers', async (c) => {
  const { field, value } = await body(c, Answer)
  const fits: Record<string, (v: string) => boolean> = { purpose: (v) => v === 'buy' || v === 'rent', areas: (v) => AREAS.includes(v as never), types: (v) => TYPES.includes(v as never), bedrooms: (v) => /^[1-9]$/.test(v), budget: (v) => /^[1-9]\d{2,9}$/.test(v) && Number(v) < 2e9, ready: (v) => v === 'yes', installments: (v) => v === 'yes' }
  if (value !== 'any' && !fits[field](value)) throw new Bad('value')
  await answer(chatId(c), field as Field, value, lang(c))
  return c.json(await state(chatId(c), lang(c)))
})
chats.post('/:id/remove', async (c) => { const r = await body(c, Remove); await remove(chatId(c), r.field, r.value, lang(c)); return c.json(await state(chatId(c), lang(c))) })
const top = async (id: string, l: Lang, without?: number) => (await state(id, l)).matches.filter((m) => m.id !== without).slice(0, 3).map((m) => m.id)
const agentName = async (id: number | null, l: Lang) => (id ? (await pool.query(`select ${l === 'ar' ? 'name_ar' : 'name_en'} as n from agents where id = $1`, [id])).rows[0].n : null)
chats.post('/:id/viewings', limit('lead', 10), async (c) => {
  const v = await body(c, NewViewing), id = chatId(c), p = phone(v.phone)
  if (!p) throw new Bad('phone')
  const r = await bookViewing(id, { ...v, phone: p }, await top(id, v.lang, v.home))
  return c.json({ starts: r.starts, agent: await agentName(r.agent, v.lang) }, 201)
})
chats.post('/:id/callbacks', limit('lead', 10), async (c) => {
  const v = await body(c, NewCallback), id = chatId(c), p = phone(v.phone)
  if (!p) throw new Bad('phone')
  const s = await state(id, v.lang)
  const r = await askCallback({ ...v, phone: p, chat: id, source: 'website', brief: s.brief, suggested: s.matches.slice(0, 3).map((m) => m.id) })
  return c.json({ agent: await agentName(r.agent, v.lang) }, 201)
})
app.route('/api/chats', chats)
app.get('/api/homes/:id/slots', async (c) => { const id = Number(c.req.param('id')); if (!Number.isInteger(id) || id < 1 || id > 2e9) throw new NotFound(); return c.json(await slots(id, lang(c))) })

// ---- webhooks: check, note down, answer. The work is done later. ----
const json = (raw: string): any => { try { return JSON.parse(raw) } catch { throw new Bad('body') } }
const once = async (db: { query: any }, source: string, id: string) => (await db.query('insert into seen (source, id) values ($1, $2) on conflict do nothing', [source, id])).rowCount === 1

app.post('/hooks/hubspot', async (c) => {
  const raw = await c.req.text()
  if (!hubspotSigned('POST', `${config.publicUrl}/hooks/hubspot`, raw, c.req.header('x-hubspot-signature-v3'), c.req.header('x-hubspot-request-timestamp'), config.hubspot.secret())) return fail(c, 401, 'signature')
  for (const e of changes(json(raw))) {
    if ((await pool.query('select 1 from seen where source = $1 and id = $2', ['hubspot', e.key])).rowCount) continue
    await changed(e.deal, e.what, e.value) // safe to run twice
    await once(pool, 'hubspot', e.key)
  }
  return c.body(null, 204)
})

const Portal = z.object({ source: z.string().regex(/^[a-z0-9_-]{2,30}$/), id: z.string().min(1).max(100), name: z.string().trim().min(1).max(80), phone: z.string().max(30), message: z.string().max(2000).default(''), ref: z.string().max(20).optional() })
app.post('/hooks/portal', async (c) => {
  const raw = await c.req.text()
  const t = c.req.header('x-timestamp') ?? ''
  if (!/^\d{10}$/.test(t) || Math.abs(Date.now() / 1000 - Number(t)) > 300 || !same(`sha256=${hmac(config.portalSecret(), `${t}.${raw}`, 'hex')}`, c.req.header('x-signature'))) return fail(c, 401, 'signature')
  const r = Portal.safeParse(json(raw))
  if (!r.success) throw new Bad(r.error.issues[0].path.join('.'))
  const p = phone(r.data.phone)
  if (!p) throw new Bad('phone')
  await enqueue(pool, 'portal', `${r.data.source}:${r.data.id}`, { ...r.data, phone: p })
  return c.json({ ok: true }, 202)
})

app.get('/hooks/whatsapp', (c) => (c.req.query('hub.mode') === 'subscribe' && same(config.whatsapp.verify(), c.req.query('hub.verify_token')) ? c.text(c.req.query('hub.challenge') ?? '') : fail(c, 401, 'token')))
app.post('/hooks/whatsapp', async (c) => {
  const raw = await c.req.text()
  if (!whatsappSigned(raw, c.req.header('x-hub-signature-256'), config.whatsapp.secret())) return fail(c, 401, 'signature')
  await tx(async (db) => { for (const m of parse(json(raw))) await enqueue(db, 'whatsapp', m.id, m) })
  return c.json({ ok: true })
})

const root = 'dist'
app.use('/assets/*', async (c, next) => { await next(); if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable') })
app.use('*', serveStatic({ root }))

if (import.meta.main) {
  await migrate(process.env.OWNER_DATABASE_URL!, process.env.APP_DB_PASSWORD!)
  if (config.demo) await tx(fill)
  await enqueue(pool, 'embed', `start:${Date.now()}`)
  const server = serve({ fetch: app.fetch, port: Number(process.env.PORT || 8000) }, (i) => log('listening', { port: i.port }))
  for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => server.close(() => pool.end().then(() => process.exit(0))))
}

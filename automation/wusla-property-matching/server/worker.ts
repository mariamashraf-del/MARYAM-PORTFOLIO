// Work that can wait: CRM, WhatsApp, leads from portals, and leads nobody reacted to.
import { setTimeout as sleep } from 'node:timers/promises'
import { certain } from './certain.ts'
import { config } from './config.ts'
import { push } from './crm.ts'
import { enqueue, log, pool, tx } from './db.ts'
import { embedHomes } from './embed.ts'
import { Refused } from './http.ts'
import { callback, passOn } from './leads.ts'
import { addWishes, own, read } from './reader.ts'
import { search } from './search.ts'
import { guessPurpose, langOf, message, newChat, sayings } from './talk.ts'
import { compose, type Incoming, send } from './whatsapp.ts'

const LEASE = '2 minutes' // `embed` may take longer. It holds its own lock.
const TRIES = 8

export type PortalLead = { source: string; id: string; name: string; phone: string; message: string; ref?: string }
async function portal(p: PortalLead) {
  const lang = p.message ? langOf(p.message) : langOf(p.name)
  const home = p.ref ? (await pool.query('select id, area, purpose from homes where ref = $1', [p.ref])).rows[0] : undefined
  const facts = certain(p.message)
  let brief = guessPurpose({ ...(home ? { purpose: home.purpose } : {}), ...facts.set })
  let wishes = own(p.message).wishes
  try { wishes = (await read(p.message)).wishes } catch { /* The agent reads the message anyway, and waiting would cost time. */ }
  if (wishes.length) brief = { ...brief, wishes: addWishes([], wishes) }
  const near = { ...(home && !brief.areas ? { areas: [home.area] } : {}), ...brief }
  const { matches } = await search(near, lang)
  await tx((db) => callback(db, { source: p.source, external: p.id, name: p.name, phone: p.phone, lang, message: p.message, brief, home: home?.id, area: home?.area, suggested: matches.filter((m) => m.id !== home?.id).slice(0, 3).map((m) => m.id) }))
}

async function whatsapp(m: Incoming) {
  const say = (lang: 'ar' | 'en') => sayings[lang].text
  const db = await pool.connect()
  try {
    // One person's messages are answered one after the other.
    await db.query('select pg_advisory_lock(hashtext($1))', [m.phone])
    if (m.text === null) return void (await enqueue(pool, 'send', m.id, { phone: m.phone, body: `${say('ar')}\n${say('en')}` }))
    const chat = await newChat(m.phone)
    const lang = langOf(m.text)
    await message(chat, m.text, lang, (t, r) => enqueue(t, 'send', m.id, { phone: m.phone, body: compose(r, chat, lang, r.nothing) }))
  } finally { await db.query('select pg_advisory_unlock(hashtext($1))', [m.phone]).catch(() => {}); db.release() }
}

const WORK: Record<string, (p: any) => Promise<unknown>> = {
  crm: (p) => push(p.lead), pass_on: (p) => passOn(p.lead, p.agent), portal, whatsapp, send: (p) => send(p.phone, p.body), embed: () => embedHomes(),
}

/** Takes one job that is due. A worker that dies gives it back after two minutes. */
export async function step(): Promise<boolean> {
  const job = (await pool.query(`update jobs set locked_until = now() + interval '${LEASE}', attempts = attempts + 1 where id = (
    select id from jobs where done_at is null and run_at <= now() and (locked_until is null or locked_until < now()) order by run_at, id limit 1 for update skip locked) returning id, kind, payload, attempts`)).rows[0]
  if (!job) return false
  const t = Date.now()
  try {
    await WORK[job.kind](job.payload)
    await pool.query('update jobs set done_at = now(), locked_until = null, error = null where id = $1', [job.id])
    log('done', { job: job.id, kind: job.kind, ms: Date.now() - t })
  } catch (e: any) {
    const final = e instanceof Refused || job.attempts >= TRIES
    const wait = Math.max((e.after ?? 0) * 1000, Math.min(5000 * 2 ** (job.attempts - 1), 600_000) * (config.minute / 60_000))
    await pool.query(`update jobs set error = $2, locked_until = null, done_at = case when $3 then now() end, run_at = now() + $4 * interval '1 millisecond' where id = $1`, [job.id, String(e.message).slice(0, 300), final, wait])
    log(final ? 'given up' : 'failed, will try again', { job: job.id, kind: job.kind, attempt: job.attempts, error: String(e.message).slice(0, 200) })
  }
  return true
}

if (import.meta.main) {
  let on = true
  for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => { on = false })
  const loop = async () => { while (on) { try { if (!(await step())) await sleep(300 + Math.random() * 200) } catch (e) { log('worker', { error: (e as Error).message }); await sleep(2000) } } }
  /** Conversations that led to nothing are deleted after 90 days. */
  const tidy = async () => { while (on) { await pool.query(`delete from chats c where touched_at < now() - interval '90 days' and not exists (select from leads l where l.chat_id = c.id)`).catch(() => {}); await pool.query(`delete from jobs where done_at < now() - interval '30 days'`).catch(() => {}); for (let i = 0; on && i < 3600; i++) await sleep(1000) } }
  await Promise.all([loop(), loop(), loop(), tidy()])
  await pool.end()
}

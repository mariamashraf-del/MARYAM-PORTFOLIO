// From a buyer to the right agent, and on to the next one if nobody reacts.
import type { Brief, Lang, Slot } from '../shared/types.ts'
import { config } from './config.ts'
import { type Db, enqueue, log, pool, tx } from './db.ts'

export class Taken extends Error {}
export type Candidate = { id: number; areas: string[]; languages: string[]; open: number; last: number }

/** Speaks the language, knows the area, has the fewest open leads, has waited longest. In this order. */
export function choose(agents: Candidate[], need: { area?: string | null; lang: Lang; keep?: number | null; passed?: number[] }): number | null {
  const free = agents.filter((a) => !need.passed?.includes(a.id))
  if (need.keep && free.some((a) => a.id === need.keep)) return need.keep
  const rank = (a: Candidate) => [a.languages.includes(need.lang) ? 0 : 1, !need.area || a.areas.includes(need.area) ? 0 : 1, a.open, a.last, a.id]
  return free.sort((a, b) => { const [x, y] = [rank(a), rank(b)]; const i = x.findIndex((v, k) => v !== y[k]); return i < 0 ? 0 : x[i] - y[i] })[0]?.id ?? null
}
const CANDIDATES = `select a.id, a.areas, a.languages, (select count(*)::int from leads l where l.agent_id = a.id and l.status in ('offered', 'accepted')) as open,
  coalesce((select extract(epoch from max(l.created_at)) from leads l where l.agent_id = a.id), 0)::float8 as last from agents a where a.active`
/** Choosing is done by one transaction at a time, so ten leads at once don't all go to the same person. */
const line = (db: Db) => db.query('select pg_advisory_xact_lock(7302)')

/** Fifteen working minutes from now. At night the clock starts in the morning. */
async function deadline(db: Db, agent: number): Promise<Date> {
  if (config.alwaysOpen) return new Date(Date.now() + config.acceptMinutes * config.minute)
  const { rows } = await db.query(`select greatest(now(), (d::date + a.works_from) at time zone $2) as at from agents a, generate_series((now() at time zone $2)::date, (now() at time zone $2)::date + 7, interval '1 day') d
    where a.id = $1 and extract(dow from d)::int <> all(a.days_off) and (d::date + a.works_to) at time zone $2 > now() order by d limit 1`, [agent, config.tz])
  return new Date((rows[0]?.at ?? new Date()).getTime() + config.acceptMinutes * config.minute)
}
async function give(db: Db, lead: number, agent: number | null) {
  const until = agent ? await deadline(db, agent) : null
  await db.query(`update leads set agent_id = $2, accept_by = $3, status = $4 where id = $1`, [lead, agent, until, agent ? 'offered' : 'unassigned'])
  await db.query('update viewings set agent_id = $2 where lead_id = $1 and active', [lead, agent])
  await db.query('insert into lead_events (lead_id, what, agent_id) values ($1, $2, $3)', [lead, agent ? 'offered' : 'nobody_left', agent])
  await sync(db, lead)
  if (until) await enqueue(db, 'pass_on', `${lead}:${agent}:${until.getTime()}`, { lead, agent }, until)
}
/** Tells the CRM about the lead as it is when the job runs, not as it was when the job was made. */
export const sync = async (db: Db, lead: number) => enqueue(db, 'crm', `${lead}:${(await db.query(`select nextval('jobs_id_seq') n`)).rows[0].n}`, { lead })

const SLOTS = `select distinct on (s.at) s.at as starts, a.id as agent from homes h join agents a on a.active and h.area = any(a.areas)
  cross join lateral (select (d::date + make_time(t, 0, 0)) at time zone $2 as at, d, t from generate_series((now() at time zone $2)::date, (now() at time zone $2)::date + 6, interval '1 day') d, unnest(array[11, 13, 15, 17]) t) s
  where h.id = $1 and h.available and s.at > now() + interval '3 hours' and extract(dow from s.d)::int <> all(a.days_off) and make_time(s.t, 0, 0) >= a.works_from and make_time(s.t, 0, 0) + interval '1 hour' <= a.works_to
    and not exists (select from viewings v where v.active and (v.agent_id = a.id or v.home_id = h.id) and v.during && tstzrange(s.at, s.at + interval '90 minutes'))
  order by s.at, ($3 = any(a.languages)) desc, (select count(*) from viewings v where v.agent_id = a.id and v.active), a.id`
export const slots = async (home: number, lang: Lang, db: Db = pool): Promise<Slot[]> => (await db.query(SLOTS, [home, config.tz, lang])).rows.map((r) => ({ starts: r.starts.toISOString(), agent: r.agent }))

type Person = { name: string; phone: string; lang: Lang }
const INSERT = `insert into leads (chat_id, source, external_id, kind, name, phone, language, message, brief, home_id, suggested) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict (source, external_id) do nothing returning id`

export async function bookViewing(chat: string, p: Person & { home: number; starts: string }, suggested: number[]): Promise<{ lead: number; starts: string; agent: number }> {
  try {
    return await tx(async (db) => {
      const c = (await db.query('select brief from chats where id = $1 for update', [chat])).rows[0]
      if (!c) throw new Taken()
      // The same person pressing twice gets the same viewing.
      const old = (await db.query('select l.id as lead, lower(v.during) as starts, v.agent_id as agent from leads l join viewings v on v.lead_id = l.id and v.active where l.chat_id = $1 and l.home_id = $2', [chat, p.home])).rows[0]
      if (old) return { ...old, starts: old.starts.toISOString() }
      await line(db)
      const slot = (await slots(p.home, p.lang, db)).find((s) => s.starts === new Date(p.starts).toISOString())
      if (!slot) throw new Taken()
      const id = (await db.query(INSERT, [chat, 'website', null, 'viewing', p.name, p.phone, p.lang, null, c.brief, p.home, suggested])).rows[0].id
      await db.query(`insert into viewings (lead_id, home_id, agent_id, during) values ($1, $2, $3, tstzrange($4, $4::timestamptz + interval '90 minutes'))`, [id, p.home, slot.agent, slot.starts])
      await give(db, id, slot.agent)
      return { lead: id, ...slot }
    })
  } catch (e: any) { if (e.code === '23P01') throw new Taken(); throw e }
}

export type Callback = Person & { chat?: string; source: string; external?: string; message?: string; brief: Brief; home?: number; area?: string; suggested: number[] }
export const askCallback = (p: Callback) => tx((db) => callback(db, p))
export async function callback(db: Db, p: Callback): Promise<{ lead: number; agent: number | null }> {
  await line(db)
  const open = (await db.query(`select id, agent_id, chat_id, kind from leads where phone = $1 and status in ('offered', 'accepted') and created_at > now() - interval '14 days' order by id desc limit 1`, [p.phone])).rows[0]
  if (open && p.chat && open.chat_id === p.chat && open.kind === 'callback') return { lead: open.id, agent: open.agent_id }
  const id = (await db.query(INSERT, [p.chat ?? null, p.source, p.external ?? null, 'callback', p.name, p.phone, p.lang, p.message ?? null, p.brief, p.home ?? null, p.suggested])).rows[0]?.id
  if (!id) { const l = (await db.query('select id, agent_id from leads where source = $1 and external_id = $2', [p.source, p.external])).rows[0]; return { lead: l.id, agent: l.agent_id } }
  const agent = choose((await db.query(CANDIDATES)).rows, { area: p.area ?? p.brief.areas?.[0], lang: p.lang, keep: open?.agent_id })
  await give(db, id, agent)
  return { lead: id, agent }
}

/** Nobody reacted in time. */
export const passOn = (lead: number, agent: number) => tx(async (db) => {
  await line(db)
  const l = (await db.query('select l.*, h.area from leads l left join homes h on h.id = l.home_id where l.id = $1 for update of l', [lead])).rows[0]
  if (!l || l.status !== 'offered' || l.agent_id !== agent || l.accept_by > new Date()) return
  const passed = [...l.passed_by, agent]
  await db.query('update leads set passed_by = $2 where id = $1', [lead, passed])
  await db.query(`insert into lead_events (lead_id, what, agent_id) values ($1, 'no_reaction', $2)`, [lead, agent])
  const busy = (await db.query('select o.agent_id from viewings v join viewings o on o.active and o.agent_id is not null and o.lead_id <> v.lead_id and o.during && v.during where v.lead_id = $1 and v.active', [lead])).rows.map((r) => r.agent_id)
  const all = (await db.query(CANDIDATES)).rows.filter((a) => !busy.includes(a.id)) as Candidate[]
  const area = l.area ?? l.brief.areas?.[0]
  await give(db, lead, choose(l.kind === 'viewing' ? all.filter((a) => a.areas.includes(area)) : all, { area, lang: l.language, passed }))
  log('lead passed on', { lead })
})

/** What agents do in the CRM comes back here. */
export const changed = (deal: string, what: 'accepted' | 'lost' | 'owner', owner?: string) => tx(async (db) => {
  const l = (await db.query('select * from leads where crm_deal = $1 for update', [deal])).rows[0]
  if (!l) return log('a deal we do not know', { deal })
  const event = (w: string, agent: number | null) => db.query('insert into lead_events (lead_id, what, agent_id) values ($1, $2, $3)', [l.id, w, agent])
  if (what === 'owner') {
    const a = (await db.query('select id from agents where crm_owner_id = $1', [owner])).rows[0]?.id
    if (!a || a === l.agent_id || l.status === 'lost') return
    const clash = (await db.query('select 1 from viewings v join viewings o on o.active and o.agent_id = $2 and o.lead_id <> v.lead_id and o.during && v.during where v.lead_id = $1 and v.active', [l.id, a])).rowCount
    await db.query(`update leads set agent_id = $2, status = 'accepted', accepted_at = coalesce(accepted_at, now()) where id = $1`, [l.id, a])
    // A manager may plan two viewings at once. The database may not, so this one loses its calendar entry for the agent.
    await db.query('update viewings set agent_id = $2 where lead_id = $1 and active', [l.id, clash ? null : a])
    return void (await event(clash ? 'moved_with_clash' : 'moved', a))
  }
  if (what === 'accepted' && (l.status === 'offered' || l.status === 'unassigned')) { await db.query(`update leads set status = 'accepted', accepted_at = now() where id = $1`, [l.id]); await event('accepted', l.agent_id) }
  if (what === 'lost' && l.status !== 'lost') { await db.query(`update leads set status = 'lost' where id = $1`, [l.id]); await db.query('update viewings set active = false where lead_id = $1', [l.id]); await event('lost', l.agent_id) }
})

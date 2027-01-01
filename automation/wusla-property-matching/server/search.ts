// Firm wishes go into SQL and are kept. Soft ones only decide the order of what is left.
import type { Brief, Field, Home, Lang, Match, Question, Reason, Relax } from '../shared/types.ts'
import { config } from './config.ts'
import { type Db, log, pool } from './db.ts'
import { embed } from './embed.ts'
import { plain } from './text.ts'

/** "We can stretch a little." */
export const STRETCH = 1.1
/** How close a sentence has to be before it is shown beside a wish. Chosen with eval/meaning.ts. */
export const CLOSE = 0.35

export function where(b: Brief): { sql: string; values: unknown[] } {
  const values: unknown[] = []
  const parts = ['h.available']
  const add = (sql: string, v: unknown) => parts.push(sql.replace('?', `$${values.push(v)}`))
  if (b.purpose) add('h.purpose = ?', b.purpose)
  if (b.areas) add('h.area = any(?)', b.areas)
  if (b.not_areas) add('h.area <> all(?)', b.not_areas)
  if (b.types) add('h.type = any(?)', b.types)
  if (b.bedrooms) add('h.bedrooms >= ?', b.bedrooms)
  if (b.size) add('h.size >= ?', Math.floor(b.size * 0.9))
  if (b.budget) add('h.price <= ?', Math.floor(b.budget * (b.stretch ? STRETCH : 1)))
  if (b.budget_min) add('h.price >= ?', b.budget_min)
  if (b.floor === 'ground') parts.push('h.floor = 0')
  if (b.floor === 'not_ground') parts.push('h.floor is distinct from 0')
  if (b.ready) parts.push('h.ready')
  if (b.installments) parts.push('h.installments')
  const musts = (b.wishes ?? []).filter((w) => w.must && w.feature).map((w) => w.feature)
  if (musts.length) add('h.features @> ?::text[]', musts)
  return { sql: parts.join(' and '), values }
}
const count = async (db: Db, b: Brief) => { const w = where(b); return (await db.query(`select count(*)::int n, min(price)::int cheapest from homes h where ${w.sql}`, w.values)).rows[0] as { n: number; cheapest: number | null } }

type Facts = Omit<Home, 'about'>
type Near = Map<string, { text: string; near: number }>

/** Points for the order. Every point has a reason that is shown to the buyer. */
export function judge(h: Facts, b: Brief, lang: Lang, lines: { feature: string | null; ar: string; en: string }[], near: Near): { score: number; reasons: Reason[] } {
  const reasons: Reason[] = []
  let score = 0
  for (const w of b.wishes ?? []) {
    if (w.feature) {
      const ok = h.features.includes(w.feature)
      reasons.push({ kind: 'feature', feature: w.feature, wish: w.quote, ok, text: lines.find((l) => l.feature === w.feature)?.[lang] })
      if (ok) score += 2
    } else {
      const hit = near.get(`${h.id}|${w.quote}`)
      if (hit) { reasons.push({ kind: 'meaning', wish: w.quote, text: hit.text }); score += 2 * hit.near } else reasons.push({ kind: 'not_mentioned', wish: w.quote })
    }
  }
  if (b.budget && h.price > b.budget) { reasons.push({ kind: 'over_budget', by: h.price - b.budget }); score -= 0.5 + (5 * (h.price - b.budget)) / b.budget }
  if (b.bedrooms && h.bedrooms > b.bedrooms) { reasons.push({ kind: 'more_rooms', by: h.bedrooms - b.bedrooms }); score -= 0.3 * (h.bedrooms - b.bedrooms) }
  return { score, reasons }
}

const SMALL = new Set('في من علي عن مع مش لو او عايز عايزه عاوز يكون تكون فيها فيه كده كمان the and with for that this has have near want'.split(' '))
const stems = (s: string) => plain(s).split(' ').map((w) => w.replace(/^(?:وال|بال|ال|لل|و|ب)(?=.{3})/, '').replace(/(?:ات|ه|s)$/, '')).filter((w) => w.length > 2 && !SMALL.has(w))

async function nearest(db: Db, b: Brief, lang: Lang, ids: number[], lines: Map<number, any[]>): Promise<{ near: Near; meaning: 'on' | 'off' | 'unused' }> {
  const near: Near = new Map()
  const free = (b.wishes ?? []).filter((w) => !w.feature).map((w) => w.quote)
  if (!free.length || !ids.length) return { near, meaning: 'unused' }
  if (config.embed) try {
    const vectors = await embed(free, 'wish')
    for (const [i, v] of vectors.entries()) {
      const { rows } = await db.query(`select distinct on (home_id) home_id, ${lang === 'ar' ? 'ar' : 'en'} as text, 1 - (embedding <=> $1::vector) as near from sentences where home_id = any($2) and embedding is not null order by home_id, embedding <=> $1::vector`, [v, ids])
      for (const r of rows) if (r.near >= CLOSE) near.set(`${r.home_id}|${free[i]}`, { text: r.text, near: r.near })
    }
    return { near, meaning: 'on' }
  } catch (e) { log('search by meaning failed', { error: (e as Error).message }) }
  // Without a model, only shared words count.
  for (const q of free) { const s = stems(q); for (const id of ids) { const l = lines.get(id)?.find((l) => stems(`${l.ar} ${l.en}`).some((w) => s.includes(w))); if (l) near.set(`${id}|${q}`, { text: l[lang], near: 0.4 }) } }
  return { near, meaning: 'off' }
}

/** One question: the one that is expected to leave the fewest homes. */
export function ask(rows: Facts[], b: Brief, asked: string[]): Question | null {
  const tally = (f: (h: Facts) => string) => [...Map.groupBy(rows, f)].map(([value, l]) => ({ value, count: l.length })).sort((a, b) => b.count - a.count)
  const fresh = (f: Field) => b[f] === undefined && !asked.includes(f)
  if (fresh('purpose')) { const o = tally((h) => h.purpose); if (o.length > 1) return { field: 'purpose', options: o } }
  if (rows.length <= 5) return null
  const ways: (Question & { left: number })[] = []
  const share = (o: { count: number }[]) => o.reduce((s, x) => s + (x.count / rows.length) ** 2, 0)
  if (fresh('areas') && !b.not_areas) { const o = tally((h) => h.area); ways.push({ field: 'areas', options: o.slice(0, 4), left: share(o) }) }
  if (fresh('types')) { const o = tally((h) => h.type); ways.push({ field: 'types', options: o.slice(0, 4), left: share(o) }) }
  const steps = (field: 'budget' | 'bedrooms', values: number[], keep: (h: Facts, v: number) => boolean) => {
    const options = [...new Set(values)].map((v) => ({ value: String(v), count: rows.filter((h) => keep(h, v)).length })).filter((o) => o.count && o.count < rows.length)
    if (options.length) ways.push({ field, options, left: options.reduce((s, o) => s + o.count / rows.length, 0) / options.length })
  }
  if (fresh('budget') && (b.purpose || asked.includes('purpose'))) {
    const p = rows.map((h) => h.price).sort((a, z) => a - z)
    const unit = p[p.length - 1] >= 1e6 ? 500_000 : 5000
    steps('budget', [0.25, 0.5, 0.75].map((q) => Math.ceil(p[Math.floor(q * (p.length - 1))] / unit) * unit), (h, v) => h.price <= v)
  }
  if (fresh('bedrooms')) steps('bedrooms', [2, 3, 4], (h, v) => h.bedrooms >= v)
  const best = ways.filter((w) => w.options.length > 1).sort((a, z) => a.left - z.left)[0]
  return best && best.left < 0.85 ? { field: best.field, options: best.options } : null
}

/** Nothing or hardly anything fits: which single change would open something? */
async function loosen(db: Db, b: Brief, now: number): Promise<Relax[]> {
  const out: Relax[] = []
  const without = (f: Field) => { const c = { ...b }; delete c[f]; if (f === 'budget') delete c.stretch; return c }
  for (const f of ['areas', 'types', 'size', 'floor', 'ready', 'installments'] as Field[]) if (b[f] !== undefined) { const { n } = await count(db, without(f)); if (n > now) out.push({ field: f, gives: n }) }
  if (b.budget) {
    const { cheapest, n } = await count(db, without('budget'))
    if (n > now && cheapest) { const unit = cheapest >= 1e6 ? 100_000 : 500; const to = Math.ceil(Math.max(cheapest, b.budget + 1) / unit) * unit; const more = (await count(db, { ...without('budget'), budget: to })).n; if (more > now) out.push({ field: 'budget', to, gives: more }) }
  }
  if (b.bedrooms && b.bedrooms > 1) { const { n } = await count(db, { ...b, bedrooms: b.bedrooms - 1 }); if (n > now) out.push({ field: 'bedrooms', to: b.bedrooms - 1, gives: n }) }
  if (b.wishes?.some((w) => w.must)) { const { n } = await count(db, { ...b, wishes: b.wishes.map((w) => ({ ...w, must: false })) }); if (n > now) out.push({ field: 'wishes', gives: n }) }
  return out.sort((a, z) => z.gives - a.gives).slice(0, 3)
}

export async function search(b: Brief, lang: Lang, asked: string[] = [], db: Db = pool): Promise<{ total: number; matches: Match[]; relax: Relax[]; question: Question | null; meaning: 'on' | 'off' | 'unused' }> {
  const w = where(b)
  const rows = (await db.query(`select id, ref, purpose, area, type, price, bedrooms, bathrooms, size, floor, ready, installments, features from homes h where ${w.sql} order by price limit 2000`, w.values)).rows as Facts[]
  const ids = rows.map((r) => r.id)
  const lines = Map.groupBy((await db.query('select home_id, feature, ar, en from sentences where home_id = any($1) order by home_id, n', [ids])).rows as any[], (l) => l.home_id as number)
  const { near, meaning } = await nearest(db, b, lang, ids, lines)
  const matches = rows.map((h) => ({ ...h, about: { ar: (lines.get(h.id) ?? []).map((l) => l.ar), en: (lines.get(h.id) ?? []).map((l) => l.en) }, ...judge(h, b, lang, lines.get(h.id) ?? [], near) }))
    .sort((a, z) => z.score - a.score || a.price - z.price).slice(0, 6)
  return { total: rows.length, matches, relax: rows.length < 3 ? await loosen(db, b, rows.length) : [], question: ask(rows, b, asked), meaning }
}

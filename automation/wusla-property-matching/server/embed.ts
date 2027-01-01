// Turns sentences into vectors, to find what is close in meaning. Optional.
import { config } from './config.ts'
import { type Db, log, pool } from './db.ts'

const PREFIX: Record<string, [string, string]> = { embeddinggemma: ['title: none | text: ', 'task: search result | query: '] }

export async function embed(texts: string[], kind: 'home' | 'wish', timeout = 4000): Promise<string[]> {
  const { url, model, key } = config.embed!
  const pre = PREFIX[model.split(':')[0]]?.[kind === 'home' ? 0 : 1] ?? ''
  const r = await fetch(`${url}/embeddings`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ model, input: texts.map((t) => pre + t) }), signal: AbortSignal.timeout(timeout) })
  if (!r.ok) throw new Error(`Embeddings: status ${r.status}`)
  const data = ((await r.json()) as any).data
  if (!Array.isArray(data) || data.length !== texts.length || data.some((d: any) => d.embedding?.length !== 768)) throw new Error('Embeddings: an answer of another size than asked for.')
  return data.map((d: any) => JSON.stringify(d.embedding))
}

/** Sentences are compared in Arabic. Wishes may come in either language. One worker does it, in small portions, because a model on the same computer also has visitors waiting. */
export async function embedHomes() {
  if (!config.embed) return
  const db = await pool.connect()
  try {
    if (!(await db.query('select pg_try_advisory_lock(7304) as mine')).rows[0].mine) return
    await portions(db)
  } finally { await db.query('select pg_advisory_unlock(7304)').catch(() => {}); db.release() }
}
async function portions(db: Db) {
  for (;;) {
    const { rows } = await db.query('select home_id, n, ar from sentences where embedding is null order by home_id, n limit 16')
    if (!rows.length) break
    const v = await embed(rows.map((r) => r.ar), 'home', 60_000)
    await db.query('update sentences s set embedding = x.v::vector from unnest($1::int[], $2::int[], $3::text[]) x(h, n, v) where s.home_id = x.h and s.n = x.n', [rows.map((r) => r.home_id), rows.map((r) => r.n), v])
  }
  log('homes are ready for search by meaning')
}

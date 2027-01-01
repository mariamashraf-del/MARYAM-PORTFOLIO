import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'

pg.types.setTypeParser(20, Number) // bigint
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10, connectionTimeoutMillis: 10_000 })
pool.on('error', (e) => log('database', { error: e.message }))
export type Db = Pick<pg.PoolClient, 'query'>

/** One line of JSON per event. Names, phone numbers and message texts don't belong in here. */
export const log = (what: string, more: Record<string, unknown> = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), what, ...more }))

/** All or nothing. Two transactions that block each other are run again. */
export async function tx<T>(fn: (db: pg.PoolClient) => Promise<T>): Promise<T> {
  for (let n = 1; ; n++) {
    const db = await pool.connect()
    try {
      await db.query('begin')
      const r = await fn(db)
      await db.query('commit')
      return r
    } catch (e: any) {
      await db.query('rollback').catch(() => {})
      if (n < 4 && (e.code === '40P01' || e.code === '40001')) continue
      throw e
    } finally { db.release() }
  }
}

/** Applies new migrations and gives the application its own, weaker database user. */
export async function migrate(ownerUrl: string, appPassword: string) {
  const db = new pg.Client({ connectionString: ownerUrl })
  await db.connect()
  try {
    await db.query('select pg_advisory_lock(7301)')
    await db.query('create table if not exists migrations (name text primary key, at timestamptz not null default now())')
    const dir = join(import.meta.dirname, '../db')
    for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
      if ((await db.query('select 1 from migrations where name = $1', [name])).rowCount) continue
      await db.query('begin')
      await db.query(readFileSync(join(dir, name), 'utf8'))
      await db.query('insert into migrations (name) values ($1)', [name])
      await db.query('commit')
    }
    const pw = pg.escapeLiteral(appPassword)
    await db.query(`do $$ begin if not exists (select from pg_roles where rolname = 'wusla_app') then create role wusla_app login; end if; end $$`)
    await db.query(`alter role wusla_app password ${pw}`)
    await db.query(`grant usage on schema public to wusla_app; grant select, insert, update on all tables in schema public to wusla_app; grant usage on all sequences in schema public to wusla_app;
      revoke insert, update on migrations from wusla_app; revoke update on lead_events from wusla_app; grant delete on chats, turns, seen, jobs to wusla_app`)
  } finally { await db.end() }
}

export const enqueue = (db: Db, kind: string, key: string | number, payload: object = {}, runAt?: Date | string) =>
  db.query('insert into jobs (kind, key, payload, run_at) values ($1, $2, $3, coalesce($4, now())) on conflict do nothing', [kind, String(key), payload, runAt ?? null])

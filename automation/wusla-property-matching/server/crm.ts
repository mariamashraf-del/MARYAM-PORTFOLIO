// HubSpot. Contacts and deals are written by our own number, so writing twice changes nothing.
import { areas, price, types, when } from '../shared/labels.ts'
import type { Brief, Lang } from '../shared/types.ts'
import { config } from './config.ts'
import { pool, tx } from './db.ts'
import { call, hmac, Refused, same } from './http.ts'
import { describe } from './talk.ts'

const h = config.hubspot
const api = (method: string, path: string, body?: unknown) => call(method, h.url + path, h.token(), body)
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

async function upsert(type: 'contacts' | 'deals', idProperty: string, id: string, properties: Record<string, string>): Promise<string> {
  const r = await api('POST', `/crm/v3/objects/${type}/batch/upsert`, { inputs: [{ idProperty, id, properties: { ...properties, [idProperty]: id } }] })
  const found = r.results?.[0]?.id
  if (!found) throw new Refused(`HubSpot saved no ${type}: ${JSON.stringify(r.errors ?? r).slice(0, 200)}`)
  return String(found)
}
const link = (a: string, aId: string, b: string, bId: string) => api('PUT', `/crm/v4/objects/${a}/${aId}/associations/default/${b}/${bId}`)

/** What the agent reads before calling. Everything written by a visitor is escaped. */
export function note(l: { brief: Brief; message: string | null; words: string[]; homes: any[]; home: any; starts: Date | null; language: Lang; source: string; chat_id: string | null }): string {
  const list = (items: string[]) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`
  const home = (x: any) => `${x.ref}, ${types.ar[x.type as 'villa']}, ${areas.ar[x.area as 'maadi']}, ${price(x.price, 'ar')}`
  const wants = describe(l.brief, 'ar')
  return `<div dir="rtl">${[
    l.starts && `<b>معاينة:</b> ${esc(when(l.starts, 'ar'))}`, l.home && `<b>البيت:</b> ${esc(home(l.home))}`, wants.length && `<b>المطلوب:</b>${list(wants)}`,
    (l.message || l.words.length) && `<b>بكلام العميل:</b>${list(l.message ? [l.message] : l.words)}`, l.homes.length && `<b>اترشح له:</b>${list(l.homes.map(home))}`,
    `<b>لغة العميل:</b> ${l.language === 'ar' ? 'العربية' : 'English'}`, `<b>المصدر:</b> ${esc(l.source)}`, l.chat_id && `${config.publicUrl}/?chat=${l.chat_id}`,
  ].filter(Boolean).join('<br>')}</div>`
}

/** Writes the lead to HubSpot as it is now. Steps that are done are remembered, and a second run for the same lead waits. */
export async function push(id: number) {
  await tx(async (db) => {
    await db.query('select pg_advisory_xact_lock(7303, $1)', [id])
    const l = (await db.query(`select l.*, a.crm_owner_id as owner, lower(v.during) as starts from leads l left join agents a on a.id = l.agent_id left join viewings v on v.lead_id = l.id and v.active where l.id = $1`, [id])).rows[0]
    if (!l) return
    const homes = (await db.query('select id, ref, type, area, price from homes where id = any($1)', [[...l.suggested, l.home_id]])).rows
    const home = homes.find((x) => x.id === l.home_id)
    const contact = l.crm_contact ?? (await upsert('contacts', 'wusla_phone', l.phone, { firstname: l.name, phone: l.phone }))
    const owner = { hubspot_owner_id: l.owner ?? '' }
    // The stage is written once. After that it belongs to the agent.
    const first = { dealname: `${l.name}${home ? `, ${home.ref}` : ''}`, pipeline: h.pipeline, dealstage: h.stageNew, ...(home ? { amount: String(home.price) } : {}) }
    const deal = await upsert('deals', 'wusla_lead', String(id), l.crm_deal ? owner : { ...first, ...owner })
    await save(id, { crm_contact: contact, crm_deal: deal })
    if (!l.crm_note) {
      await link('deals', deal, 'contacts', contact)
      const words = l.chat_id ? (await db.query(`select body from turns where chat_id = $1 and sender = 'buyer' and marks is not null and created_at <= $2 order by id desc limit 8`, [l.chat_id, l.created_at])).rows.reverse().map((t) => t.body) : []
      const made = await api('POST', '/crm/v3/objects/notes', { properties: { hs_timestamp: new Date(l.created_at).toISOString(), hs_note_body: note({ ...l, words, home, homes: homes.filter((x) => l.suggested.includes(x.id)) }), ...(l.owner ? owner : {}) } })
      await link('notes', made.id, 'deals', deal)
      await link('notes', made.id, 'contacts', contact)
      await save(id, { crm_note: String(made.id) })
    }
  })
  /** Saved at once, outside the waiting transaction, so that a later failure doesn't forget it. */
  async function save(lead: number, v: Record<string, string>) {
    const k = Object.keys(v)
    await pool.query(`update leads set ${k.map((c, i) => `${c} = $${i + 2}`).join(', ')} where id = $1`, [lead, ...Object.values(v)])
  }
}

/** Signature version 3: method, address, body and time, with the app's client secret. At most five minutes old. */
export function signed(method: string, url: string, body: string, signature: string | undefined, timestamp: string | undefined, secret: string, now = Date.now()): boolean {
  const t = Number(timestamp)
  return !!timestamp && Number.isFinite(t) && Math.abs(now - t) <= 300_000 && same(hmac(secret, method + url + body + timestamp, 'base64'), signature)
}
export type Change = { key: string; deal: string; what: 'accepted' | 'lost' | 'owner'; value: string }
/** Our own changes come back as events too. Only what people do counts. */
export function changes(events: unknown): Change[] {
  if (!Array.isArray(events)) return []
  return events.flatMap((e: any): Change[] => {
    if (!e || e.subscriptionType !== 'deal.propertyChange' || e.changeSource === 'INTEGRATION' || e.objectId == null) return []
    const base = { key: `${e.eventId}:${e.objectId}:${e.occurredAt}`, deal: String(e.objectId), value: String(e.propertyValue ?? '') }
    if (e.propertyName === 'hubspot_owner_id') return [{ ...base, what: 'owner' }]
    if (e.propertyName !== 'dealstage' || base.value === h.stageNew) return []
    return [{ ...base, what: base.value === h.stageLost ? 'lost' : 'accepted' }]
  })
}

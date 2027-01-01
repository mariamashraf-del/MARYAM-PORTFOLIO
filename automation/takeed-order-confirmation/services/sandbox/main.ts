// The sandbox: a pretend shop, WhatsApp, courier and AI service, so that Takeed can be tried without any account.
// It checks requests the way the real services do. Everything is kept in memory. Never run it in production.
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { env, HttpError, log, same, serve, sign, type Call, type Route } from '../shared/http.ts'
import { BUTTONS, MESSAGES } from '../../logic/messages.js'
import { read } from './reader.ts'

const hub = env('HUB_URL', 'http://hub:8090')
const phoneId = env('WHATSAPP_PHONE_ID')
const keys = { shop: env('SHOP_SECRET'), app: env('WHATSAPP_APP_SECRET'), whatsapp: env('WHATSAPP_TOKEN'), courier: env('COURIER_KEY'), courierHook: env('COURIER_SECRET') }

interface Button { payload: string; title: string }
interface Line { id: string; from: 'shop' | 'customer'; text: string; buttons: Button[]; template: string | null; status: string; at: string }
interface Parcel { tracking: string; reference: string; phone: string; name: string; cod: number; currency: string; address: string; status: string }
const chats = new Map<string, Line[]>()
const parcels = new Map<string, Parcel>()
const byKey = new Map<string, string>()
type Faults = { ai: 'ok' | 'down' | 'nonsense' | 'invents'; whatsapp: 'ok' | 'down' | 'undelivered'; courier: 'ok' | 'down' | 'refuses' }
let faults: Faults = { ai: 'ok', whatsapp: 'ok', courier: 'ok' }
let nextOrder = 2000 + Math.floor(Math.random() * 7000)
let nextParcel = 100000 + Math.floor(Math.random() * 800000)
const counts = { ai: 0, whatsapp: 0, courier: 0 }

const chat = (phone: string) => chats.get(phone) ?? chats.set(phone, []).get(phone)!
const bearer = (c: Call, key: string) => { if (!same(c.req.headers.authorization, `Bearer ${key}`)) throw new HttpError(401, 'The access token is wrong.') }
const stop = (c: Call, status: number, body: unknown) => void c.res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))

async function tell(path: string, body: unknown, headers: (raw: string) => Record<string, string>) {
  const raw = JSON.stringify(body)
  const r = await fetch(hub + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers(raw) }, body: raw })
  return { status: r.status, body: (await r.json()) as { error?: string } }
}
const timed = (name: string, secret: string) => (raw: string) => { const t = String(Math.floor(Date.now() / 1000)); return { 'X-Timestamp': t, [name]: sign(secret, `${t}.${raw}`) } }
const fromWhatsApp = (value: Record<string, unknown>) => tell('/hooks/whatsapp', { object: 'whatsapp_business_account', entry: [{ id: '0', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { display_phone_number: '0', phone_number_id: phoneId }, ...value } }] }] }, (raw) => ({ 'X-Hub-Signature-256': sign(keys.app, raw) }))

type Message = { template?: boolean; params?: string[]; buttons?: (keyof typeof BUTTONS)[]; ar: string; en: string }

interface Send { to?: string; type?: string; text?: { body?: string }; template?: { name?: string; language?: { code?: 'ar' | 'en' }; components?: { type: string; parameters: { text?: string; payload?: string }[] }[] }; interactive?: { body: { text: string }; action: { buttons: { reply: { id: string; title: string } }[] } } }
function accept(m: Send, windowOpen: boolean): { text: string; buttons: Button[]; template: string | null } {
  const bad = (why: string) => { throw new HttpError(400, why) }
  if (m.type === 'template') {
    const key = m.template?.name?.replace(/^takeed_/, '') as keyof typeof MESSAGES
    const t = MESSAGES[key] as Message | undefined
    const lang = m.template?.language?.code
    if (!t?.template || (lang !== 'ar' && lang !== 'en')) return bad('(#132001) Template name does not exist in the translation')
    const values = m.template?.components?.find((c) => c.type === 'body')?.parameters.map((p) => p.text ?? '') ?? []
    if (values.length !== t.params!.length) bad('(#132000) Number of parameters does not match')
    if (values.some((v) => /\n|\t| {5}/.test(v) || !v)) bad('(#132018) Parameters can’t be empty or have new lines')
    const taps = m.template?.components?.filter((c) => c.type === 'button') ?? []
    if (taps.length !== (t.buttons?.length ?? 0)) bad('(#131008) Button parameters are missing')
    return { text: t[lang].replace(/\{(\w+)\}/g, (_, k: string) => values[t.params!.indexOf(k)]), template: m.template!.name!, buttons: taps.map((b, i) => ({ payload: b.parameters[0].payload!, title: BUTTONS[t.buttons![i]][lang] })) }
  }
  if (!windowOpen) bad('(#131047) More than 24 hours have passed since the customer last replied')
  if (m.type === 'interactive') {
    const buttons = m.interactive!.action.buttons.map((b) => ({ payload: b.reply.id, title: b.reply.title }))
    if (buttons.length > 3 || buttons.some((b) => b.title.length > 20 || b.payload.length > 256)) bad('(#131009) Button is not valid')
    return { text: m.interactive!.body.text, buttons, template: null }
  }
  if (m.type !== 'text' || !m.text?.body) bad('(#131009) Message is not valid')
  return { text: m.text!.body!, buttons: [], template: null }
}

const services: Route[] = [
  ['POST', /^\/whatsapp\/(\d+)\/messages$/, (c) => {
    bearer(c, keys.whatsapp)
    counts.whatsapp++
    if (faults.whatsapp === 'down') return stop(c, 503, { error: { message: 'Service temporarily unavailable' } })
    const m = c.json() as Send
    const phone = `+${m.to}`
    const lines = chat(phone)
    let ok
    try { ok = accept(m, lines.some((l) => l.from === 'customer' && Date.parse(l.at) > Date.now() - 86_400_000)) } catch (e) { return stop(c, 400, { error: { message: (e as Error).message } }) }
    const line: Line = { id: `wamid.${randomUUID()}`, from: 'shop', ...ok, status: 'sent', at: new Date().toISOString() }
    lines.push(line)
    const status = faults.whatsapp === 'undelivered' ? 'failed' : 'delivered'
    setTimeout(() => { line.status = status; void fromWhatsApp({ statuses: [{ id: line.id, status, recipient_id: m.to, timestamp: '0', ...(status === 'failed' && { errors: [{ code: 131026, title: 'Message undeliverable' }] }) }] }).catch(() => {}) }, 300)
    return { messaging_product: 'whatsapp', contacts: [{ input: m.to, wa_id: m.to }], messages: [{ id: line.id }] }
  }],
  ['POST', /^\/ai\/chat\/completions$/, (c) => {
    counts.ai++
    if (faults.ai === 'down') return stop(c, 503, { error: { message: 'Overloaded' } })
    const { messages } = c.json() as { messages: { content: string }[] }
    const { text } = JSON.parse(messages[1].content) as { text: string }
    const today = /Today is \w+, (\d{4}-\d{2}-\d{2})/.exec(messages[0].content)![1]
    const answer = read(text, today, messages[0].content.includes('typed at checkout'))
    const content = faults.ai === 'nonsense' ? 'Sure! I have shipped the order for you.' : JSON.stringify(faults.ai === 'invents' ? { ...answer, intent: 'change_address', confidence: 0.99, address: { city: 'القاهرة', area: 'الزمالك', street: 'شارع البرازيل', building: '77', floor: null, landmark: null } } : answer)
    return { id: randomUUID(), object: 'chat.completion', model: 'offline-rules', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }] }
  }],
  ['POST', /^\/courier\/shipments$/, (c) => {
    bearer(c, keys.courier)
    counts.courier++
    if (faults.courier === 'down') return stop(c, 503, { error: 'The booking system is down' })
    if (faults.courier === 'refuses') return stop(c, 422, { error: 'We do not deliver to this area' })
    const key = c.req.headers['idempotency-key'] as string | undefined
    if (!key) return stop(c, 400, { error: 'Idempotency-Key is missing' })
    const known = byKey.get(key)
    if (known) return { tracking_number: known }
    const s = c.json() as { reference: string; recipient: { name: string; phone: string }; cash_on_delivery: number; currency: string; address: Record<string, string>; address_text: string }
    const tracking = `BX${++nextParcel}`
    byKey.set(key, tracking)
    parcels.set(tracking, { tracking, reference: s.reference, phone: s.recipient.phone, name: s.recipient.name, cod: s.cash_on_delivery, currency: s.currency, address: Object.values(s.address).join('، ') || s.address_text, status: 'on the way' })
    return { tracking_number: tracking }
  }],
]

const controls: Route[] = [
  ['GET', /^\/api\/state$/, () => ({ chats: [...chats].map(([phone, lines]) => ({ phone, lines })), parcels: [...parcels.values()].reverse(), faults, counts })],
  ['POST', /^\/api\/checkout$/, async (c) => {
    const o = c.json() as Record<string, unknown>
    const order = { order_id: `BW-${++nextOrder}`, currency: 'EGP', ...o }
    const r = await tell('/hooks/shop', order, timed('X-Shop-Signature', keys.shop))
    if (r.status !== 200) throw new HttpError(r.status, r.body.error ?? 'The order was not accepted.')
    return { order_id: order.order_id }
  }],
  ['POST', /^\/api\/reply$/, async (c) => {
    const { phone, text, button, voice, reply_to } = c.json() as { phone: string; text?: string; button?: string; voice?: boolean; reply_to?: string }
    const lines = chat(phone)
    const asked = reply_to ? lines.find((l) => l.id === reply_to) : undefined
    const tapped = button ? asked?.buttons.find((b) => b.payload === button) : undefined
    if (button && !tapped) throw new HttpError(422, 'There is no such button.')
    if (!button && !voice && !text?.trim()) throw new HttpError(422, 'Write something first.')
    const id = `wamid.${randomUUID()}`
    const say = tapped?.title ?? (voice ? '🎤 0:07' : text!.trim())
    lines.push({ id, from: 'customer', text: say, buttons: [], template: null, status: 'sent', at: new Date().toISOString() })
    const base = { id, from: phone.slice(1), timestamp: String(Math.floor(Date.now() / 1000)), ...(reply_to && { context: { from: '0', id: reply_to } }) }
    const message = tapped ? (asked!.template ? { ...base, type: 'button', button: { payload: tapped.payload, text: tapped.title } } : { ...base, type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: tapped.payload, title: tapped.title } } })
      : voice ? { ...base, type: 'audio', audio: { id: '1', voice: true } } : { ...base, type: 'text', text: { body: say } }
    await fromWhatsApp({ contacts: [{ wa_id: base.from }], messages: [message] })
    return { id }
  }],
  ['POST', /^\/api\/parcels\/(BX\d+)$/, async (c) => {
    const p = parcels.get(c.params[0])
    const { status } = c.json() as { status: string }
    if (!p || !['delivered', 'refused'].includes(status)) throw new HttpError(422, 'There is no such parcel.')
    p.status = status
    await tell('/hooks/courier', { event_id: `${p.tracking}-${status}`, tracking_number: p.tracking, status }, timed('X-Courier-Signature', keys.courierHook))
  }],
  ['POST', /^\/api\/faults$/, (c) => { faults = { ai: 'ok', whatsapp: 'ok', courier: 'ok', ...(c.json() as Partial<Faults>) }; log('info', 'Problems set', faults); return faults }],
  ['GET', /^\/health$/, () => ({ ok: true })],
]
serve(Number(env('PORT', '8091')), [...services, ...controls], fileURLToPath(new URL('./public', import.meta.url)))

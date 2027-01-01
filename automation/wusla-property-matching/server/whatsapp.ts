// WhatsApp Cloud API: the same conversation, without the page.
import { areas, price, questions, roomsCount, types } from '../shared/labels.ts'
import type { Lang, Match, Question } from '../shared/types.ts'
import { config } from './config.ts'
import { call, hmac, Later, same } from './http.ts'

const w = config.whatsapp
export const signed = (body: string, header: string | undefined, secret: string) => same(`sha256=${hmac(secret, body, 'hex')}`, header)

export type Incoming = { id: string; phone: string; text: string | null }
export const parse = (hook: any, phoneId = w.phoneId): Incoming[] =>
  (Array.isArray(hook?.entry) ? hook.entry : []).flatMap((e: any) => e?.changes ?? []).map((c: any) => c?.value).filter((v: any) => v?.metadata?.phone_number_id === phoneId).flatMap((v: any) => v.messages ?? [])
    .filter((m: any) => m?.id && /^\d{8,15}$/.test(String(m.from))).map((m: any) => ({ id: String(m.id), phone: `+${m.from}`, text: m.type === 'text' && m.text?.body ? String(m.text.body).slice(0, 600) : null }))

/** At most three homes, one question and a link to the rest. */
export function compose(r: { say: string; question: Question | null; total: number; matches: Match[] }, chat: string, lang: Lang, nothing: boolean): string {
  const homes = nothing ? [] : r.matches.slice(0, 3).map((h, i) => `${i + 1}. ${types[lang][h.type]}, ${areas[lang][h.area]}, ${roomsCount(h.bedrooms, lang)}, ${h.size} m²\n${price(h.price, lang)}`)
  const link = `${config.publicUrl}/?chat=${chat}`
  return [r.say, ...homes, homes.length && (lang === 'ar' ? `التفاصيل وحجز المعاينة: ${link}` : `Details and viewings: ${link}`), r.question && questions[lang][r.question.field]].filter(Boolean).join('\n\n')
}
export async function send(phone: string, body: string): Promise<string> {
  const r = await call('POST', `${w.url}/${w.phoneId}/messages`, w.token(), { messaging_product: 'whatsapp', to: phone.slice(1), type: 'text', text: { body, preview_url: false } })
  const id = r.messages?.[0]?.id
  if (!id) throw new Later('An answer without a message number.')
  return id
}

import { z } from 'zod'

/** What the rest of the system understands, whatever the sender's format was. */
export interface Incoming { source: string; id: string; lane: string; payload: { kind: string } & Record<string, unknown> }

/** Mobile numbers from Egypt and the Gulf, written in any common way, as +201012345678. Returns null for anything else. */
export function phone(text: string): string | null {
  let d = text.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^00/, '')
  if (/^01[0125]\d{8}$/.test(d)) d = `2${d}`
  if (/^05\d{8}$/.test(d)) return null // Saudi or Emirati: impossible to tell without the country code.
  return /^(201[0125]\d{8}|9665\d{8}|9715\d{8}|965[4569]\d{7}|974[3567]\d{7}|973[36]\d{7}|968[79]\d{7})$/.test(d) ? `+${d}` : null
}

const part = z.string().trim().max(120).optional()
const order = z.object({
  order_id: z.string().regex(/^[\w-]{1,40}$/),
  payment_method: z.enum(['cod', 'prepaid']),
  currency: z.string().regex(/^[A-Z]{3}$/),
  total: z.number().positive().max(10_000_000),
  customer: z.object({ name: z.string().trim().min(1).max(80), phone: z.string().transform((v, c) => phone(v) ?? (c.addIssue({ code: 'custom', message: 'not a mobile number from Egypt or the Gulf' }), z.NEVER)) }),
  items: z.array(z.object({ sku: z.string().max(40), name: z.string().trim().min(1).max(120), quantity: z.int().min(1).max(999), price: z.number().min(0) })).min(1).max(100),
  address: z.object({ line: z.string().trim().min(3).max(300), city: part, area: part }),
}).refine((o) => Math.abs(o.items.reduce((n, i) => n + i.price * i.quantity, 0) - o.total) <= 1000, { message: 'the total is far from the sum of the items', path: ['total'] })

export function readOrder(body: unknown): { ok: true; event: Incoming } | { ok: false; error: string } {
  const r = order.safeParse(body)
  if (!r.success) return { ok: false, error: r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ') }
  const o = r.data
  const typed = Object.fromEntries(Object.entries({ city: o.address.city, area: o.address.area }).filter(([, v]) => v))
  return { ok: true, event: { source: 'shop', id: o.order_id, lane: o.customer.phone, payload: {
    kind: 'order', shop_order_id: o.order_id, payment: o.payment_method, currency: o.currency, total: o.total, customer: o.customer, items: o.items,
    address: typed, address_text: [o.address.line, o.address.area, o.address.city].filter(Boolean).join('، '),
  } } }
}

interface WaMessage { id: string; from: string; type: string; text?: { body: string }; button?: { payload: string; text: string }; interactive?: { button_reply?: { id: string; title: string } }; context?: { id?: string } }
interface WaStatus { id: string; status: string; recipient_id: string; errors?: { title?: string }[] }

/** Turns a WhatsApp Cloud API webhook into events. One webhook can carry several messages and receipts. */
export function readWhatsApp(body: unknown, phoneId: string): Incoming[] {
  const out: Incoming[] = []
  for (const entry of (body as { entry?: { changes?: { value?: { metadata?: { phone_number_id?: string }; messages?: WaMessage[]; statuses?: WaStatus[] } }[] }[] })?.entry ?? []) {
    for (const { value } of entry.changes ?? []) {
      if (!value || value.metadata?.phone_number_id !== phoneId) continue
      for (const m of value.messages ?? []) {
        const from = phone(`+${m.from}`)
        if (!from || !m.id) continue
        // Buttons under a template arrive as "button", and buttons under a normal message as "interactive".
        const tapped = m.button?.payload ?? m.interactive?.button_reply?.id
        const [, action, orderId] = /^(confirm|edit_address|cancel):(\d{1,18})$/.exec(tapped ?? '') ?? []
        const type = action ? 'button' : m.type === 'text' ? 'text' : m.type
        out.push({ source: 'whatsapp', id: m.id, lane: from, payload: {
          kind: 'message', wa_id: m.id, from, type, reply_to: m.context?.id ?? null, button_action: action ?? null, button_order: orderId ?? null,
          text: (m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? '').slice(0, 2000),
        } })
      }
      for (const s of value.statuses ?? []) {
        const to = phone(`+${s.recipient_id}`)
        if (to && ['sent', 'delivered', 'read', 'failed'].includes(s.status)) out.push({ source: 'whatsapp', id: `${s.id}:${s.status}`, lane: to, payload: { kind: 'status', wa_id: s.id, status: s.status, error: s.errors?.[0]?.title ?? null } })
      }
    }
  }
  return out
}

export const courierUpdate = z.object({ event_id: z.string().min(1).max(80), tracking_number: z.string().min(1).max(40), status: z.enum(['delivered', 'refused']) })
export const officeAction = z.object({
  action: z.enum(['approve', 'cancel', 'ask_again', 'remind', 'ship_now']),
  address: z.object({ city: z.string().trim().min(1).max(120), area: z.string().trim().min(1).max(120), street: z.string().trim().min(1).max(120), building: part, floor: part, landmark: part })
    .refine((a) => a.building || a.landmark, 'a building or a landmark is needed').transform((a) => Object.fromEntries(Object.entries(a).filter(([, v]) => v))).optional(),
})

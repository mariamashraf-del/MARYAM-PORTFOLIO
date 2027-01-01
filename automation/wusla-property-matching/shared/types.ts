// What the server, the web page and the tests agree on.
import { z } from 'zod'

export const AREAS = ['new_cairo', 'madinaty', 'zayed', 'october', 'maadi', 'heliopolis', 'nasr_city', 'mohandessin'] as const
export const TYPES = ['apartment', 'duplex', 'studio', 'townhouse', 'villa'] as const
export const FEATURES = ['school', 'quiet', 'sunny', 'green_view', 'metro', 'renovated', 'parking', 'security', 'pool', 'shops', 'lift', 'garden', 'roof', 'pets', 'step_free'] as const
export type Area = (typeof AREAS)[number]
export type HomeType = (typeof TYPES)[number]
export type Feature = (typeof FEATURES)[number]
export type Lang = 'ar' | 'en'

/** A wish in the buyer's own words. With a feature it is checked exactly, without one it is compared by meaning. */
export const Wish = z.object({ quote: z.string().max(200), feature: z.enum(FEATURES).nullable(), must: z.boolean() })
export type Wish = z.infer<typeof Wish>

/** Everything the buyer has asked for so far. Missing means: not said. */
export const Brief = z.object({
  purpose: z.enum(['buy', 'rent']).optional(),
  areas: z.array(z.enum(AREAS)).optional(),
  not_areas: z.array(z.enum(AREAS)).optional(),
  types: z.array(z.enum(TYPES)).optional(),
  bedrooms: z.number().int().min(1).max(9).optional(),
  size: z.number().int().min(20).max(2000).optional(),
  budget_min: z.number().int().positive().optional(),
  budget: z.number().int().positive().optional(),
  stretch: z.literal(true).optional(),
  floor: z.enum(['not_ground', 'ground']).optional(),
  ready: z.literal(true).optional(),
  installments: z.literal(true).optional(),
  wishes: z.array(Wish).max(12).optional(),
})
export type Brief = z.infer<typeof Brief>
export type Field = keyof Brief

/** Where in a message something was understood, so that the page can highlight it. */
export type Mark = { from: number; to: number; field: Field }

export type Reason = { kind: 'feature'; feature: Feature; wish: string; ok: boolean; text?: string } | { kind: 'meaning'; wish: string; text: string } | { kind: 'not_mentioned'; wish: string } | { kind: 'over_budget'; by: number } | { kind: 'more_rooms'; by: number }

export type Home = {
  id: number; ref: string; purpose: 'buy' | 'rent'; area: Area; type: HomeType; price: number; bedrooms: number; bathrooms: number; size: number; floor: number | null
  ready: boolean; installments: boolean; features: Feature[]; about: { ar: string[]; en: string[] }
}
export type Match = Home & { score: number; reasons: Reason[] }
export type Relax = { field: Field; to?: number; gives: number }
export type Question = { field: Field; options: { value: string; count: number }[] }
export type Turn = { id: number; from: 'buyer' | 'wusla'; text?: string; marks?: Mark[]; say?: string; question?: Question | null }
export type ChatState = { id: string; brief: Brief; turns: Turn[]; total: number; matches: Match[]; relax: Relax[]; meaning: 'on' | 'off' | 'unused' }

export const NewMessage = z.object({ text: z.string().trim().min(1).max(600), lang: z.enum(['ar', 'en']) })
export const Answer = z.object({ field: z.enum(['purpose', 'areas', 'types', 'bedrooms', 'budget', 'ready', 'installments']), value: z.string().max(40) })
export const Remove = z.object({ field: z.string(), value: z.string().max(200).optional() })
export const NewViewing = z.object({ home: z.number().int(), starts: z.iso.datetime(), agent: z.number().int(), name: z.string().trim().min(2).max(80), phone: z.string().max(30), lang: z.enum(['ar', 'en']), agreed: z.literal(true) })
export const NewCallback = NewViewing.pick({ name: true, phone: true, lang: true, agreed: true })
export type Slot = { starts: string; agent: number }

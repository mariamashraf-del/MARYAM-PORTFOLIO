import { getProduct, type Product } from '../data/products'

export type CartItems = Record<string, number>
export type Delivery = 'standard' | 'express'

export const FREE_DELIVERY_FROM = 7500
export const STANDARD = 600
export const EXPRESS = 1400
const PROMOS: Record<string, number> = { VELORA10: 10 }

export const isPromo = (code: string) => code in PROMOS

export interface Line { product: Product; quantity: number; total: number }
export interface Totals { lines: Line[]; count: number; subtotal: number; percent: number; discount: number; delivery: number; toFreeDelivery: number; total: number }

/** The one place where money is added up. The drawer, cart, checkout and order all use it. */
export function getTotals(items: CartItems, promo: string | null, method: Delivery = 'standard'): Totals {
  const lines = Object.entries(items).flatMap(([slug, quantity]) => {
    const product = getProduct(slug)
    return product ? [{ product, quantity, total: product.price * quantity }] : []
  })
  const subtotal = lines.reduce((sum, l) => sum + l.total, 0)
  const percent = promo ? (PROMOS[promo] ?? 0) : 0
  const discount = Math.round((subtotal * percent) / 100)
  const goods = subtotal - discount
  const standard = goods >= FREE_DELIVERY_FROM ? 0 : STANDARD
  const delivery = lines.length === 0 ? 0 : method === 'express' ? EXPRESS : standard
  return {
    lines, subtotal, percent, discount, delivery,
    count: lines.reduce((n, l) => n + l.quantity, 0),
    toFreeDelivery: Math.max(0, FREE_DELIVERY_FROM - goods),
    total: goods + delivery,
  }
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const money = (cents: number) => usd.format(cents / 100).replace(/\.00$/, '')

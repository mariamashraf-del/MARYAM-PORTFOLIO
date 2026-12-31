import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { getProduct } from '../data/products'
import type { Address } from '../lib/checkout'
import { getTotals, isPromo, type CartItems, type Delivery } from '../lib/pricing'

export interface Order {
  id: string
  placedAt: string
  /** Names and prices are copied in, so an old order doesn't change when the catalogue does. */
  lines: { slug: string; name: string; size: string; price: number; quantity: number }[]
  subtotal: number
  discount: number
  delivery: number
  total: number
  method: Delivery
  address: Address
}

interface Shop {
  cart: CartItems
  wishlist: string[]
  promo: string | null
  orders: Order[]
  drawer: boolean
  /** Returns how many were added. Less than asked for when stock runs short. */
  add: (slug: string, quantity?: number) => number
  setQuantity: (slug: string, quantity: number) => void
  remove: (slug: string) => void
  toggleWish: (slug: string) => void
  applyPromo: (code: string) => boolean
  clearPromo: () => void
  placeOrder: (address: Address, method: Delivery) => string | null
  setDrawer: (open: boolean) => void
}

/** Saved data can be old or edited by hand: keep only products that exist, in amounts we have. */
function cleanCart(value: unknown): CartItems {
  if (!value || typeof value !== 'object') return {}
  return Object.fromEntries(
    Object.entries(value).flatMap(([slug, n]) => {
      const quantity = Math.min(Math.floor(Number(n)), getProduct(slug)?.stock ?? 0)
      return quantity > 0 ? [[slug, quantity]] : []
    }),
  )
}

export const useShop = create<Shop>()(
  persist(
    (set, get) => ({
      cart: {}, wishlist: [], promo: null, orders: [], drawer: false,
      add: (slug, quantity = 1) => {
        const { cart } = get()
        const before = cart[slug] ?? 0
        const after = Math.min(before + quantity, getProduct(slug)?.stock ?? 0)
        if (after > before) set({ cart: { ...cart, [slug]: after } })
        return Math.max(0, after - before)
      },
      setQuantity: (slug, quantity) => set(({ cart }) => ({ cart: cleanCart({ ...cart, [slug]: quantity }) })),
      remove: (slug) => set(({ cart }) => { const next = { ...cart }; delete next[slug]; return { cart: next } }),
      toggleWish: (slug) => set(({ wishlist }) => ({ wishlist: wishlist.includes(slug) ? wishlist.filter((s) => s !== slug) : [slug, ...wishlist] })),
      applyPromo: (input) => {
        const code = input.trim().toUpperCase()
        if (!isPromo(code)) return false
        set({ promo: code })
        return true
      },
      clearPromo: () => set({ promo: null }),
      placeOrder: (address, method) => {
        const { cart, promo, orders } = get()
        const t = getTotals(cart, promo, method)
        if (t.lines.length === 0) return null
        const id = `V${Date.now().toString(36).slice(-6).toUpperCase()}`
        const order: Order = {
          id, method, address, placedAt: new Date().toISOString(),
          lines: t.lines.map(({ product: p, quantity }) => ({ slug: p.slug, name: p.name, size: p.size, price: p.price, quantity })),
          subtotal: t.subtotal, discount: t.discount, delivery: t.delivery, total: t.total,
        }
        set({ orders: [order, ...orders].slice(0, 10), cart: {}, promo: null })
        return id
      },
      setDrawer: (drawer) => set({ drawer }),
    }),
    {
      name: 'velora:shop',
      version: 1,
      partialize: ({ cart, wishlist, promo, orders }) => ({ cart, wishlist, promo, orders }),
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<Shop>
        return {
          ...current,
          cart: cleanCart(s.cart),
          wishlist: Array.isArray(s.wishlist) ? s.wishlist.filter((slug) => getProduct(slug)) : [],
          promo: typeof s.promo === 'string' && isPromo(s.promo) ? s.promo : null,
          orders: Array.isArray(s.orders) ? s.orders : [],
        }
      },
    },
  ),
)

// A second tab sees changes to the bag straight away.
window.addEventListener('storage', (e) => { if (e.key === 'velora:shop') void useShop.persist.rehydrate() })

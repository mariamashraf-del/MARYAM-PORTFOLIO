import type { CategorySlug } from '../data/categories'
import { getCategory } from '../data/categories'
import type { Product, SkinType } from '../data/products'

export const sorts = { featured: 'Most loved', new: 'New first', low: 'Price, low to high', high: 'Price, high to low', name: 'Name, A to Z' } as const
export type Sort = keyof typeof sorts

export interface Query { category: CategorySlug | null; skin: SkinType | null; inStock: boolean; search: string; sort: Sort }

export function searchProducts(all: Product[], text: string) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  return all.filter((p) => {
    const haystack = [p.name, p.short, p.ingredients, getCategory(p.category)!.name, ...p.skin].join(' ').toLowerCase()
    return words.every((w) => haystack.includes(w))
  })
}

const rank = (p: Product) => p.bestseller ?? 99
const compare: Record<Sort, (a: Product, b: Product) => number> = {
  featured: (a, b) => rank(a) - rank(b),
  new: (a, b) => Number(!!b.isNew) - Number(!!a.isNew),
  low: (a, b) => a.price - b.price,
  high: (a, b) => b.price - a.price,
  name: (a, b) => a.name.localeCompare(b.name),
}

export function queryProducts(all: Product[], q: Query) {
  return searchProducts(all, q.search)
    .filter((p) => (!q.category || p.category === q.category) && (!q.skin || p.skin.includes(q.skin)) && (!q.inStock || p.stock > 0))
    .sort(compare[q.sort])
}

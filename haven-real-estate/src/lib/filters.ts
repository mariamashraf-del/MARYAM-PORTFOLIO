import { useSearchParams } from 'react-router'
import { features, regions, types, type Feature, type Home, type HomeType, type Region } from '../data/types'

export const prices = [2, 3, 5, 7.5, 10, 15, 20, 30, 40].map((m) => m * 1_000_000)
export const sizes = [50, 100, 200, 300, 400, 500]
export const sorts = { new: 'Newest first', low: 'Price, low to high', high: 'Price, high to low', large: 'Largest first' } as const
export type Sort = keyof typeof sorts
export interface Filters { q: string; type: HomeType | ''; region: Region | ''; min: number; max: number; beds: number; size: number; features: Feature[]; sold: boolean; sort: Sort }

const pick = <T extends string>(list: readonly T[], v: string | null): T | '' => list.find((x) => x === v) ?? ''
const count = (v: string | null) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0 }
export const readFilters = (p: URLSearchParams): Filters => ({
  q: p.get('q') ?? '', type: pick(types, p.get('type')), region: pick(regions, p.get('region')), min: count(p.get('min')), max: count(p.get('max')), beds: count(p.get('beds')), size: count(p.get('size')),
  features: features.filter((f) => p.getAll('with').includes(f)), sold: p.has('sold'), sort: (p.get('sort') ?? '') in sorts ? (p.get('sort') as Sort) : 'new',
})
export function writeFilters(f: Partial<Filters>) {
  const p = new URLSearchParams()
  for (const k of ['q', 'type', 'region', 'min', 'max', 'beds', 'size'] as const) if (f[k]) p.set(k, String(f[k]))
  f.features?.forEach((x) => p.append('with', x))
  if (f.sold) p.set('sold', '1')
  if (f.sort && f.sort !== 'new') p.set('sort', f.sort)
  return p
}
export const homesPath = (f: Partial<Filters>) => { const p = writeFilters(f); return p.size ? `/homes?${p}` : '/homes' }

export function useFilters() {
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params)
  const set = (f: Partial<Filters>) => setParams((p) => { const n = writeFilters({ ...readFilters(p), ...f }); if (p.has('map')) n.set('map', '1'); return n }, { replace: true, preventScrollReset: true })
  return { filters, set, clear: () => setParams({}, { replace: true, preventScrollReset: true }) }
}

export function applyFilters(homes: Home[], f: Filters): Home[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean)
  const out = homes.filter((h) => {
    if ((!f.sold && h.status === 'Sold') || (f.type && h.type !== f.type) || (f.region && h.region !== f.region)) return false
    if (h.price < f.min || (f.max && h.price > f.max) || h.beds < f.beds || h.floor < f.size) return false
    if (!f.features.every((x) => h.features.includes(x))) return false
    const text = `${h.name} ${h.suburb} ${h.region} ${h.type} ${h.features.join(' ')} ${h.summary}`.toLowerCase()
    return words.every((w) => text.includes(w))
  })
  const by: Record<Sort, (a: Home, b: Home) => number> = { new: (a, b) => b.listed.localeCompare(a.listed), low: (a, b) => a.price - b.price, high: (a, b) => b.price - a.price, large: (a, b) => b.floor - a.floor }
  return out.sort((a, b) => by[f.sort](a, b) || a.name.localeCompare(b.name))
}

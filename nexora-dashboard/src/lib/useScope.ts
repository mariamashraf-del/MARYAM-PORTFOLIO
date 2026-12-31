import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { create } from 'zustand'
import { HISTORY } from '../data/seed'
import { plans, regions, type Plan, type Region } from '../data/types'
import { useWorkspace } from '../store/workspace'
import { fromIndex, isDay, sayDay, today, toIndex } from './dates'
import { changeAt, type Range } from './metrics'

export const presets = { 7: '7 days', 30: '30 days', 90: '90 days', 365: '12 months' } as const
export const MIN_DAYS = 7
const KEYS = ['last', 'from', 'to', 'plan', 'region']

/** While the time ribbon is being dragged, the range lives here and every chart follows it. */
export const useDraft = create<{ range: Range | null; set: (range: Range | null) => void }>()((set) => ({ range: null, set: (range) => set({ range }) }))

/** The period and filters shared by Overview, Analytics and Reports. They live in the URL. */
export function useScope() {
  const [params, setParams] = useSearchParams()
  const draft = useDraft((s) => s.range)
  const { customers, settings } = useWorkspace((s) => s.data)
  const now = toIndex(today())
  const first = now - HISTORY + 1
  const from = params.get('from')
  const to = params.get('to')
  const last = Number(params.get('last'))
  const custom = isDay(from) && isDay(to) && toIndex(from) >= first && toIndex(to) <= now && toIndex(to) - toIndex(from) >= MIN_DAYS - 1
  const preset = custom ? null : last in presets ? last : 90
  const start = draft ? draft.from : custom ? toIndex(from) : now - (preset ?? 90) + 1
  const end = draft ? draft.to : custom ? toIndex(to) : now
  const range = useMemo<Range>(() => ({ from: start, to: end }), [start, end])
  const plan = plans.find((p) => p === params.get('plan')) ?? null
  const region = regions.find((r) => r === params.get('region')) ?? null

  const inRegion = useMemo(() => customers.filter((c) => !region || c.region === region), [customers, region])
  // A customer belongs to the plan they have, or had when they left, at the end of the period.
  const list = useMemo(() => inRegion.filter((c) => !plan || (changeAt(c, range.to) ?? c.changes[0]).plan === plan), [inRegion, plan, range.to])

  const set = (values: Record<string, string | null>) => setParams((p) => { const n = new URLSearchParams(p); for (const [k, v] of Object.entries(values)) if (v) n.set(k, v); else n.delete(k); return n }, { replace: true, preventScrollReset: true })
  return {
    range, preset: draft ? null : preset, plan, region, customers: list, prices: settings.prices, now, first,
    label: `${sayDay(range.from)} to ${sayDay(range.to)}`,
    setPreset: (n: number) => set({ last: n === 90 ? null : String(n), from: null, to: null }),
    setRange: (r: Range) => set({ last: null, from: fromIndex(r.from), to: fromIndex(r.to) }),
    setPlan: (p: Plan | '') => set({ plan: p }),
    setRegion: (r: Region | '') => set({ region: r }),
  }
}

/** Keeps the period and filters when moving between pages. */
export function useScopedPath() {
  const [params] = useSearchParams()
  const keep = new URLSearchParams(KEYS.flatMap((k) => (params.get(k) ? [[k, params.get(k)!]] : [])))
  return (path: string) => (keep.size ? `${path}?${keep}` : path)
}

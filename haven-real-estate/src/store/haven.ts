import { useMemo } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { seedHomes } from '../data/homes'
import type { Enquiry, EnquiryState, Home } from '../data/types'

interface Haven {
  /** Homes added or edited in the office, by id. The rest come from the seed data. */
  changed: Record<string, Home>
  removed: string[]
  saved: string[]
  enquiries: Enquiry[]
  toggleSaved: (id: string) => void
  saveHome: (h: Home) => boolean
  removeHome: (id: string) => void
  addEnquiry: (e: Omit<Enquiry, 'id' | 'at' | 'state'>) => Enquiry
  setEnquiry: (id: string, state: EnquiryState) => void
  removeEnquiry: (id: string) => void
  reset: () => void
}

const KEY = 'haven:site'
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
const ok = (h: unknown): h is Home => { const x = h as Home; return !!x && typeof x.id === 'string' && typeof x.name === 'string' && Array.isArray(x.photos) && x.photos.length > 0 && Array.isArray(x.features) && [x.price, x.lat, x.lon, x.floor].every(Number.isFinite) }

export const useHaven = create<Haven>()(
  persist(
    (set, get) => ({
      changed: {}, removed: [], saved: [], enquiries: [],
      toggleSaved: (id) => set(({ saved }) => ({ saved: saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id] })),
      // The browser gives about 5 MB. If photos fill it, keep the old version and say so.
      saveHome: (h) => {
        const { changed } = get()
        try { set({ changed: { ...changed, [h.id]: h } }); return true } catch { try { set({ changed }) } catch { /* already the saved version */ } return false }
      },
      removeHome: (id) => set((s) => { const { [id]: _, ...changed } = s.changed; return { changed, removed: seedHomes.some((h) => h.id === id) ? [...s.removed, id] : s.removed, saved: s.saved.filter((x) => x !== id) } }),
      addEnquiry: (e) => { const full: Enquiry = { ...e, id: newId(), at: new Date().toISOString(), state: 'New' }; set((s) => ({ enquiries: [full, ...s.enquiries] })); return full },
      setEnquiry: (id, state) => set((s) => ({ enquiries: s.enquiries.map((e) => (e.id === id ? { ...e, state } : e)) })),
      removeEnquiry: (id) => set((s) => ({ enquiries: s.enquiries.filter((e) => e.id !== id) })),
      reset: () => set({ changed: {}, removed: [], enquiries: [] }),
    }),
    {
      name: KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ changed, removed, saved, enquiries }) => ({ changed, removed, saved, enquiries }),
      merge: (stored, current) => {
        const s = (stored ?? {}) as Partial<Haven>
        const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
        return { ...current, changed: Object.fromEntries(Object.entries(s.changed ?? {}).filter(([, h]) => ok(h))), removed: strings(s.removed), saved: strings(s.saved), enquiries: Array.isArray(s.enquiries) ? s.enquiries.filter((e) => e?.id && e.name && e.at) : [] }
      },
    },
  ),
)
window.addEventListener('storage', (e) => { if (e.key === KEY) void useHaven.persist.rehydrate() })

/** All homes as they are now: seed data with the office's changes on top. */
export function useHomes(): Home[] {
  const changed = useHaven((s) => s.changed)
  const removed = useHaven((s) => s.removed)
  return useMemo(() => [...Object.values(changed).filter((h) => !seedHomes.some((s) => s.id === h.id)), ...seedHomes.filter((h) => !removed.includes(h.id)).map((h) => changed[h.id] ?? h)], [changed, removed])
}

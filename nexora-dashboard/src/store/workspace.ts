import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { createSeed, moveDates } from '../data/seed'
import type { Change, Customer, Data, Person, Project, Settings } from '../data/types'
import { isDay, today, toIndex } from '../lib/dates'
import { latest } from '../lib/metrics'

export type Theme = 'system' | 'light' | 'dark'

interface Workspace {
  data: Data
  theme: Theme
  /** The last action, and the data from just before it, for undo. */
  notice: { text: string; before: Data | null } | null
  addCustomer: (c: Omit<Customer, 'id' | 'changes' | 'habit' | 'fading'>, start: Omit<Change, 'day'>) => void
  editCustomer: (id: string, c: Partial<Customer>, next?: Omit<Change, 'day'>) => void
  deleteCustomer: (id: string) => void
  saveProject: (p: Omit<Project, 'id'>, id?: string) => void
  deleteProject: (id: string) => void
  savePerson: (p: Omit<Person, 'id'>, id?: string) => void
  deletePerson: (id: string, replacement: string) => void
  setSettings: (s: Partial<Settings>) => void
  setRead: (ids: string[], read: boolean) => void
  setTheme: (t: Theme) => void
  undo: () => void
  dismiss: () => void
  reset: () => void
}

const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

/** Adds a change today, or replaces the one already made today. History before today is never rewritten. */
export function withChange(c: Customer, next: Omit<Change, 'day'>): Change[] {
  const last = latest(c)
  if (last.plan === next.plan && last.seats === next.seats) return c.changes
  const day = today()
  return [...c.changes.filter((x) => x.day !== day), { ...next, day }]
}

export const useWorkspace = create<Workspace>()(
  persist(
    (set, get) => {
      const act = (text: string, change: (d: Data) => Partial<Data>) => { const before = get().data; set({ data: { ...before, ...change(before) }, notice: { text, before } }) }
      return {
        data: createSeed(), theme: 'system', notice: null,
        addCustomer: (c, start) => act(`${c.name} added`, (d) => ({ customers: [...d.customers, { ...c, id: newId('c'), habit: 1.1, fading: null, changes: [{ ...start, day: today() }] }] })),
        editCustomer: (id, c, next) => act('Customer saved', (d) => ({ customers: d.customers.map((x) => (x.id === id ? { ...x, ...c, changes: next ? withChange(x, next) : x.changes } : x)) })),
        deleteCustomer: (id) => act(`${get().data.customers.find((c) => c.id === id)?.name} deleted`, (d) => ({ customers: d.customers.filter((c) => c.id !== id), projects: d.projects.filter((p) => p.customer !== id) })),
        saveProject: (p, id) => act(id ? 'Project saved' : `${p.name} added`, (d) => ({ projects: id ? d.projects.map((x) => (x.id === id ? { ...p, id } : x)) : [...d.projects, { ...p, id: newId('j') }] })),
        deleteProject: (id) => act('Project deleted', (d) => ({ projects: d.projects.filter((p) => p.id !== id) })),
        savePerson: (p, id) => act(id ? 'Team member saved' : `${p.name} added`, (d) => ({ people: id ? d.people.map((x) => (x.id === id ? { ...p, id } : x)) : [...d.people, { ...p, id: newId('p') }] })),
        deletePerson: (id, to) => act('Team member removed', (d) => ({
          people: d.people.filter((p) => p.id !== id),
          customers: d.customers.map((c) => (c.owner === id ? { ...c, owner: to } : c)),
          projects: d.projects.map((p) => (p.people.includes(id) || p.lead === id ? { ...p, lead: p.lead === id ? to : p.lead, people: [...new Set(p.people.map((x) => (x === id ? to : x)))] } : p)),
        })),
        setSettings: (s) => act('Settings saved', (d) => ({ settings: { ...d.settings, ...s } })),
        setRead: (ids, read) => set(({ data }) => ({ data: { ...data, read: read ? [...new Set([...data.read, ...ids])] : data.read.filter((x) => !ids.includes(x)) } })),
        setTheme: (theme) => set({ theme }),
        undo: () => { const before = get().notice?.before; if (before) set({ data: before, notice: { text: 'Undone', before: null } }) },
        dismiss: () => set({ notice: null }),
        reset: () => act('Demo data restored', () => createSeed()),
      }
    },
    {
      name: 'nexora:workspace',
      version: 1,
      partialize: ({ data, theme }) => ({ data, theme }),
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<Workspace>
        const d = s.data
        const theme = s.theme === 'light' || s.theme === 'dark' ? s.theme : 'system'
        const usable = d && isDay(d.seeded) && [d.customers, d.projects, d.people, d.read].every(Array.isArray) && d.people.length > 0 && !!d.settings?.prices && !!d.settings.alerts && d.customers.every((c) => Array.isArray(c?.changes) && c.changes.length > 0)
        if (!usable) return { ...current, theme }
        const gap = toIndex(today()) - toIndex(d.seeded)
        return { ...current, theme, data: gap > 0 ? moveDates(d, gap) : d }
      },
    },
  ),
)

window.addEventListener('storage', (e) => { if (e.key === 'nexora:workspace') void useWorkspace.persist.rehydrate() })

const system = matchMedia('(prefers-color-scheme: dark)')
const applyTheme = () => { const { theme } = useWorkspace.getState(); document.documentElement.dataset.theme = theme === 'system' ? (system.matches ? 'dark' : 'light') : theme }
applyTheme()
useWorkspace.subscribe(applyTheme)
system.addEventListener('change', applyTheme)

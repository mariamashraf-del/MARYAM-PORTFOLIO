import type { Day } from '../lib/dates'

export const plans = ['Starter', 'Team', 'Scale'] as const
export type Plan = (typeof plans)[number]
export const regions = ['Europe', 'North America', 'Middle East', 'Asia Pacific'] as const
export type Region = (typeof regions)[number]
export const channels = ['Referral', 'Search', 'Events', 'Partner', 'Outbound'] as const
export type Channel = (typeof channels)[number]
export const projectStatuses = ['Planned', 'Active', 'Paused', 'Done'] as const
export type ProjectStatus = (typeof projectStatuses)[number]

/** From this day, the customer has this plan and this many seats. No seats means they left. */
export interface Change { day: Day; plan: Plan; seats: number }

export interface Customer {
  id: string
  name: string
  contact: string
  email: string
  region: Region
  channel: Channel
  owner: string
  /** The whole subscription history, oldest first. Every revenue figure comes from here. */
  changes: Change[]
  /** Sessions per seat on a working day. */
  habit: number
  /** If set, use drops off from this day. */
  fading: Day | null
}
export interface Project { id: string; name: string; customer: string; lead: string; people: string[]; status: ProjectStatus; start: Day; due: Day; finished: Day | null; hours: number; logged: number }
export interface Person { id: string; name: string; email: string; role: string; capacity: number }

export const alertKinds = { joined: 'New customers', left: 'Customers who leave', seats: 'Plan and seat changes', usage: 'Drops in use', project: 'Late and upcoming projects', workload: 'Overloaded people' } as const
export type AlertKind = keyof typeof alertKinds
export interface Settings { workspace: string; prices: Record<Plan, number>; target: number; alerts: Record<AlertKind, boolean> }
export interface Data { seeded: Day; customers: Customer[]; projects: Project[]; people: Person[]; settings: Settings; read: string[] }

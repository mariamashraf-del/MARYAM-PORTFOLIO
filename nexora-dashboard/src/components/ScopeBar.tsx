import { plans, regions, type Plan, type Region } from '../data/types'
import { presets, useScope } from '../lib/useScope'
import Ribbon from './Ribbon'
import s from './ScopeBar.module.css'

/** One period and one pair of filters for everything on the page. */
export default function ScopeBar({ title, scope }: { title: string; scope: ReturnType<typeof useScope> }) {
  return (
    <section className={`${s.bar} noprint`} aria-label="Period and filters">
      <div className={s.top}>
        <h1>{title}</h1>
        <div className={s.presets} role="group" aria-label="Period">
          {Object.entries(presets).map(([n, label]) => <button key={n} aria-pressed={scope.preset === Number(n)} onClick={() => scope.setPreset(Number(n))}>{label}</button>)}
        </div>
        <div className={s.filters}>
          <select aria-label="Plan" value={scope.plan ?? ''} onChange={(e) => scope.setPlan(e.target.value as Plan | '')}><option value="">All plans</option>{plans.map((p) => <option key={p}>{p}</option>)}</select>
          <select aria-label="Region" value={scope.region ?? ''} onChange={(e) => scope.setRegion(e.target.value as Region | '')}><option value="">All regions</option>{regions.map((p) => <option key={p}>{p}</option>)}</select>
        </div>
        <p className={s.label}>{scope.label}</p>
      </div>
      <Ribbon scope={scope} />
    </section>
  )
}

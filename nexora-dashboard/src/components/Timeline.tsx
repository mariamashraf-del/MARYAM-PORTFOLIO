import type { Project } from '../data/types'
import { fromIndex, sayDay, sayMonth, today, toIndex } from '../lib/dates'
import { isLate } from '../lib/metrics'
import s from './Timeline.module.css'

/** Projects on a shared calendar. The filled part of each bar is the share of hours used. */
export default function Timeline({ projects, customerOf, onOpen }: { projects: Project[]; customerOf: (p: Project) => string; onOpen: (p: Project) => void }) {
  if (!projects.length) return <p className={s.none}>No projects match these filters.</p>
  const now = today()
  const list = [...projects].sort((a, b) => a.start.localeCompare(b.start))
  const first = Math.min(toIndex(now), ...list.map((p) => toIndex(p.start))) - 4
  const last = Math.max(toIndex(now), ...list.map((p) => toIndex(p.due))) + 4
  const at = (i: number) => ((i - first) / (last - first)) * 100
  const months: number[] = []
  for (let i = first; i <= last; i++) if (fromIndex(i).endsWith('-01')) months.push(i)
  return (
    <div className={s.scroll} tabIndex={0} role="region" aria-label="Project timeline">
      <div className={s.chart} style={{ minWidth: `${Math.max(46, months.length * 9)}rem` }}>
        <div className={s.months} aria-hidden="true">{months.map((m) => <span key={m} style={{ left: `${at(m)}%` }}>{sayMonth(m)}</span>)}</div>
        <ul>
          {months.map((m) => <li key={m} className={s.grid} style={{ left: `${at(m)}%` }} aria-hidden="true" />)}
          <li className={s.now} style={{ left: `${at(toIndex(now))}%` }}><span>Today</span></li>
          {list.map((p) => {
            const left = at(toIndex(p.start))
            const width = at(toIndex(p.due)) - left
            const late = isLate(p, now)
            const label = `${p.name}, ${customerOf(p)}`
            return (
              <li key={p.id}>
                <button onClick={() => onOpen(p)} title={`${label}: ${sayDay(p.start)} to ${sayDay(p.due)}, ${p.logged} of ${p.hours} hours`}>
                  <span className={s.label} style={left > 60 ? { right: `${100 - left - width}%` } : { left: `${left}%` }}>{label}<small>{late ? 'Late' : p.status}</small></span>
                  <span className={s.bar} data-status={p.status} style={{ left: `${left}%`, width: `${width}%` }}><i style={{ width: `${Math.min(100, (p.logged / p.hours) * 100)}%` }} /></span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

import type { Cohort } from '../lib/metrics'
import s from './charts.module.css'

/** Already a table, so it needs no table twin. The darker the cell, the more customers stayed. */
export default function Cohorts({ rows }: { rows: Cohort[] }) {
  const width = Math.max(...rows.map((r) => r.kept.length), 0)
  return (
    <div className={s.scroll} tabIndex={0} role="region" aria-label="Customers kept, by the quarter they joined">
      <table className={s.cohorts}>
        <thead><tr><th scope="col">Joined</th>{Array.from({ length: width }, (_, i) => <th key={i} scope="col">{i === 0 ? 'Same quarter' : `+${i}`}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.label}><th scope="row">{r.label} <small>{r.size} joined</small></th>{r.kept.map((v, i) => <td key={i} style={{ background: `color-mix(in oklab, var(--s1) calc(6% + ${v.toFixed(2)} * var(--heat) * 1%), var(--page))` }}>{Math.round(v * 100)}%</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

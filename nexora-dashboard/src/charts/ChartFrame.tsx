import { useState, type ReactNode } from 'react'
import s from './charts.module.css'

export interface Key { label: string; color: string; line?: boolean }
interface Props { title: string; note?: string; legend?: Key[]; table: { head: string[]; rows: (string | number)[][] }; children: ReactNode; className?: string }

/** A chart's title, legend and its twin: the same figures as a table. */
export default function ChartFrame({ title, note, legend, table, children, className = '' }: Props) {
  const [asTable, setAsTable] = useState(false)
  return (
    <figure className={`${s.frame} ${className}`} aria-label={title}>
      <figcaption className={s.head}>
        <div><h2>{title}</h2>{note && <p>{note}</p>}</div>
        <button className={s.toggle} aria-pressed={asTable} aria-label={`Show ${title} as a table`} onClick={() => setAsTable(!asTable)}>Table</button>
        {legend && !asTable && <ul className={s.legend} style={{ flexBasis: '100%' }}>{legend.map((k) => <li key={k.label}><i data-line={k.line || undefined} style={{ background: k.color }} />{k.label}</li>)}</ul>}
      </figcaption>
      {asTable ? (
        <div className={s.scroll} tabIndex={0} role="region" aria-label={`${title}, table`}>
          <table className={s.table}>
            <thead><tr>{table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, k) => (k === 0 ? <th key={k} scope="row">{c}</th> : <td key={k}>{c}</td>))}</tr>)}</tbody>
          </table>
        </div>
      ) : children}
    </figure>
  )
}

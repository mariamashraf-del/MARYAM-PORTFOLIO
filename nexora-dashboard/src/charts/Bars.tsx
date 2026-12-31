import s from './charts.module.css'

/** Ranked bars in one colour. Every bar has its value beside it. */
export default function Bars({ rows, format, note }: { rows: { label: string; value: number }[]; format: (n: number) => string; note?: (n: number) => string }) {
  const max = Math.max(...rows.map((r) => r.value), 1)
  return <ul className={s.bars}>{rows.map((r) => <li key={r.label} title={note && `${r.label}: ${format(r.value)}, ${note(r.value)}`}><span>{r.label}</span><strong>{format(r.value)}</strong><div aria-hidden="true"><span style={{ width: `${(Math.max(0, r.value) / max) * 100}%` }} /></div></li>)}</ul>
}

import s from './bits.module.css'

/** Use of a limit. Beyond the limit, the bar is full and changes colour; the figure beside it says by how much. */
export default function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const over = value > max
  return <div className={s.meter} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} aria-valuetext={`${Math.round(value)} of ${max}`} data-over={over}><span style={{ width: `${Math.min(100, (value / Math.max(1, max)) * 100)}%` }} /></div>
}

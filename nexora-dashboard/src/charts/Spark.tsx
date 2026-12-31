/** A small trend next to a figure. The figure and its change carry the meaning, so this is hidden from screen readers. */
export default function Spark({ values }: { values: number[] }) {
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const x = (i: number) => 3 + (i / Math.max(1, values.length - 1)) * 94
  const y = (v: number) => 27 - ((v - lo) / (hi - lo || 1)) * 24
  return (
    <svg viewBox="0 0 100 30" width="100" height="30" aria-hidden="true">
      <path d={values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')} fill="none" stroke="var(--axis)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(values.at(-1)!)} r="3" fill="var(--s1)" />
    </svg>
  )
}

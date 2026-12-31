import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { spaced, ticks, useWidth } from './scale'
import s from './charts.module.css'

export interface Line { label: string; color: string; values: (number | null)[]; quiet?: boolean }
interface Props {
  kind: 'line' | 'columns'
  /** The accessible name: what the chart shows. */
  label: string
  /** Full names for the tooltip, short ones for the axis. */
  names: string[]
  axis: string[]
  series: Line[]
  format: (n: number) => string
  tick?: (n: number) => string
  height?: number
  area?: boolean
  target?: { value: number; label: string }
  total?: string
}
const LEFT = 58
const TOP = 14
const BOTTOM = 28

/** Lines, or stacked columns that can go below zero. One crosshair and one readout for all series. */
export default function Series({ kind, label, names, axis, series, format, tick = format, height = 280, area, target, total }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [at, setAt] = useState<number | null>(null)
  const n = names.length
  const columns = kind === 'columns'
  const sum = (i: number, up: boolean) => series.reduce((a, l) => { const v = l.values[i] ?? 0; return (up ? v > 0 : v < 0) ? a + v : a }, 0)
  const indexes = names.map((_, i) => i)
  const all = columns ? indexes.flatMap((i) => [sum(i, true), sum(i, false)]) : series.flatMap((l) => l.values.filter((v): v is number => v !== null))
  const marks = ticks(Math.min(...all, 0), Math.max(...all, target?.value ?? 0))
  const lo = marks[0]
  const hi = marks[marks.length - 1]
  const right = Math.max(LEFT + 1, width - 10)
  const plot = right - LEFT
  const y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (height - TOP - BOTTOM)
  const band = plot / Math.max(1, n)
  const x = (i: number) => (columns ? LEFT + band * (i + 0.5) : n === 1 ? LEFT + plot / 2 : LEFT + (plot * i) / (n - 1))
  const bar = Math.max(2, Math.min(24, band - 2))

  const find = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT
    setAt(Math.max(0, Math.min(n - 1, columns ? Math.floor(px / band) : Math.round((px / plot) * (n - 1)))))
  }
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, Home: -n, End: n }[e.key]
    if (step === undefined) return
    e.preventDefault()
    setAt((i) => Math.max(0, Math.min(n - 1, (i ?? n - 1) + step)))
  }
  const path = (values: (number | null)[]) => values.map((v, i) => (v === null ? '' : `${i === 0 || values[i - 1] === null ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)).join('')

  const stack = (i: number) => {
    let up = 0
    let down = 0
    const parts = series.map((l) => { const v = l.values[i] ?? 0; const from = v >= 0 ? up : down; if (v >= 0) up += v; else down += v; return { l, v, from, to: from + v } }).filter((p) => p.v !== 0)
    return parts.map((p) => {
      const outer = p.v > 0 ? p.to === up : p.to === down
      const y0 = y(p.from)
      const raw = y(p.to) - y0
      const gap = outer ? 0 : Math.min(2, Math.abs(raw) / 2)
      const h = raw < 0 ? raw + gap : raw - gap
      const r = outer ? Math.min(4, Math.abs(h), bar / 2) : 0
      const dir = h < 0 ? 1 : -1
      const X = x(i) - bar / 2
      return <path key={p.l.label} fill={p.l.color} d={`M${X} ${y0}V${y0 + h + r * dir}Q${X} ${y0 + h} ${X + r} ${y0 + h}H${X + bar - r}Q${X + bar} ${y0 + h} ${X + bar} ${y0 + h + r * dir}V${y0}Z`} />
    })
  }

  return (
    <div ref={ref} className={s.plot} style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="application" aria-roledescription="chart" aria-label={`${label}. Use the left and right arrow keys to read values.`} tabIndex={0}
          onPointerMove={find} onPointerDown={find} onPointerLeave={() => setAt(null)} onKeyDown={onKey} onBlur={() => setAt(null)}>
          {marks.map((v) => <g key={v}><line className={v === 0 ? s.zero : s.grid} x1={LEFT} x2={right} y1={y(v)} y2={y(v)} /><text className={s.tick} x={LEFT - 10} y={y(v) + 4} textAnchor="end">{tick(v)}</text></g>)}
          {spaced(n, plot).map((i) => <text key={i} className={s.tick} x={x(i)} y={height - 6} textAnchor={columns ? 'middle' : i === 0 ? 'start' : x(i) > right - 30 ? 'end' : 'middle'}>{axis[i]}</text>)}
          {columns && at !== null && <rect x={LEFT + band * at} y={TOP} width={band} height={height - TOP - BOTTOM} fill="var(--tint)" />}
          {columns && indexes.map((i) => <g key={i}>{stack(i)}</g>)}
          {columns && <line className={s.zero} x1={LEFT} x2={right} y1={y(0)} y2={y(0)} />}
          {target && <><line className={s.target} x1={LEFT} x2={right} y1={y(target.value)} y2={y(target.value)} /><text className={s.tick} x={LEFT + 6} y={y(target.value) - 7}>{target.label}</text></>}
          {!columns && at !== null && <line className={s.cross} x1={x(at)} x2={x(at)} y1={TOP} y2={height - BOTTOM} />}
          {!columns && area && <path d={`${path(series[0].values)}L${x(n - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill={series[0].color} opacity={0.1} />}
          {!columns && series.map((l) => <path key={l.label} d={path(l.values)} fill="none" stroke={l.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
          {!columns && series.map((l) => { const i = at ?? n - 1; const v = l.values[i]; return v === null || v === undefined || (at === null && l.quiet) ? null : <circle key={l.label} className={s.dot} cx={x(i)} cy={y(v)} r={5} fill={l.color} /> })}
        </svg>
      )}
      {at !== null && at < n && (
        <div className={s.tip} role="status" style={x(at) > width / 2 ? { right: width - x(at) + 14 } : { left: x(at) + 14 }}>
          <p>{names[at]}</p>
          <ul>
            {series.map((l) => l.values[at] !== null && <li key={l.label}><i style={{ background: l.color }} />{l.label}<strong>{format(l.values[at] ?? 0)}</strong></li>)}
            {total && <li>{total}<strong>{format(series.reduce((a, l) => a + (l.values[at] ?? 0), 0))}</strong></li>}
            {target && <li>{target.label}</li>}
          </ul>
        </div>
      )}
    </div>
  )
}

import { useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { useWidth } from '../charts/scale'
import { fromIndex, sayDay } from '../lib/dates'
import { usdShort } from '../lib/format'
import { mrrAt, type Range } from '../lib/metrics'
import { MIN_DAYS, useDraft, type useScope } from '../lib/useScope'
import s from './ScopeBar.module.css'

const HEIGHT = 62
type Part = 'from' | 'to' | 'all' | 'new'

/** Two years of revenue. The window on it sets the period for the whole page: drag an end, drag the middle, or draw a new one. */
export default function Ribbon({ scope }: { scope: ReturnType<typeof useScope> }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const setDraft = useDraft((st) => st.set)
  const drag = useRef<{ part: Part; at: number; start: Range } | null>(null)
  const { first, now, range, customers, prices } = scope
  const span = now - first
  const x = (i: number) => ((i - first) / span) * width

  const points = useMemo(() => {
    const step = 5
    const out: [number, number][] = []
    for (let i = first; i < now; i += step) out.push([i, mrrAt(customers, i, prices)])
    out.push([now, mrrAt(customers, now, prices)])
    return out
  }, [customers, prices, first, now])
  const top = Math.max(...points.map((p) => p[1]), 1)
  const line = points.map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)} ${(HEIGHT - 3 - (v / top) * (HEIGHT - 12)).toFixed(1)}`).join('')
  const quarters = useMemo(() => {
    const out: number[] = []
    for (let i = first; i <= now; i++) { const d = fromIndex(i); if (d.endsWith('-01') && ['01', '04', '07', '10'].includes(d.slice(5, 7))) out.push(i) }
    return out
  }, [first, now])

  const clamp = (part: Part, r: Range, delta: number): Range => {
    if (part === 'from') return { from: Math.max(first, Math.min(r.to - MIN_DAYS + 1, r.from + delta)), to: r.to }
    if (part === 'to') return { from: r.from, to: Math.min(now, Math.max(r.from + MIN_DAYS - 1, r.to + delta)) }
    const d = Math.max(first - r.from, Math.min(now - r.to, delta))
    return { from: r.from + d, to: r.to + d }
  }
  const dayAt = (e: PointerEvent) => first + Math.round(((e.clientX - ref.current!.getBoundingClientRect().left) / width) * span)
  const down = (part: Part) => (e: PointerEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { part, at: dayAt(e), start: range }
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const day = Math.max(first, Math.min(now, dayAt(e)))
    if (d.part === 'new') { if (Math.abs(day - d.at) >= MIN_DAYS - 1) setDraft({ from: Math.min(day, d.at), to: Math.max(day, d.at) }) }
    else setDraft(clamp(d.part, d.start, dayAt(e) - d.at))
  }
  const up = () => {
    const draft = useDraft.getState().range
    drag.current = null
    if (draft) { scope.setRange(draft); setDraft(null) }
  }
  const cancel = () => { drag.current = null; setDraft(null) }
  const onKey = (part: 'from' | 'to') => (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -30, PageUp: 30, Home: -9999, End: 9999 }[e.key]
    if (!step) return
    e.preventDefault()
    scope.setRange(clamp(part, range, step))
  }
  const handlers = { onPointerMove: move, onPointerUp: up, onPointerCancel: cancel }

  return (
    <div ref={ref} className={s.ribbon}>
      {width > 0 && (
        <>
          <svg width={width} height={84} aria-hidden="true" onPointerDown={down('new')} {...handlers}>
            <rect width={width} height={HEIGHT} fill="transparent" />
            <rect className={s.window} x={x(range.from)} width={Math.max(2, x(range.to) - x(range.from))} height={HEIGHT} fill="var(--page)" onPointerDown={down('all')} {...handlers} />
            <path d={`${line}V${HEIGHT}H0Z`} fill="var(--s1)" opacity={0.14} pointerEvents="none" />
            <path d={line} fill="none" stroke="var(--s1)" strokeWidth={2} pointerEvents="none" />
            <line x2={width} y1={HEIGHT} y2={HEIGHT} stroke="var(--axis)" />
            {quarters.map((q, k) => {
              const px = x(q)
              const wide = width > 700 || k % 2 === 1
              const month = fromIndex(q).slice(5, 7)
              return <g key={q}><line x1={px} x2={px} y1={HEIGHT} y2={HEIGHT + 5} stroke="var(--axis)" />{wide && px < width - 45 && <text className={s.year} x={px + 4} y={HEIGHT + 17}>{month === '01' ? fromIndex(q).slice(0, 4) : { '04': 'Apr', '07': 'Jul', '10': 'Oct' }[month]}</text>}</g>
            })}
          </svg>
          {(['from', 'to'] as const).map((part) => (
            <div key={part} className={s.handle} style={{ left: Math.max(4, Math.min(width - 4, x(range[part]))) }} role="slider" tabIndex={0}
              aria-label={part === 'from' ? 'First day of the period' : 'Last day of the period'} aria-valuemin={first} aria-valuemax={now} aria-valuenow={range[part]}
              aria-valuetext={`${sayDay(range[part])}, ${usdShort(mrrAt(customers, range[part], prices))} a month`} onPointerDown={down(part)} onKeyDown={onKey(part)} {...handlers} />
          ))}
        </>
      )}
    </div>
  )
}

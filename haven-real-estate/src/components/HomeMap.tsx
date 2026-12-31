import { Minus, Plus, Scan } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router'
import type { Home } from '../data/types'
import { coast } from '../lib/coast'
import { rand, randShort } from '../lib/format'
import Photo from './Photo'
import s from './HomeMap.module.css'

/** Map units: a degree of latitude is 1000, and longitude is shortened to match at this latitude. */
const project = (lon: number, lat: number) => [(lon - 18.28) * 829, (-33.86 - lat) * 1000] as const
const unproject = (x: number, y: number) => ({ lon: 18.28 + x / 829, lat: -33.86 - y / 1000 })
const land = `${coast.map(([lon, lat], i) => `${i ? 'L' : 'M'}${project(lon, lat).map((v) => v.toFixed(1)).join(' ')}`).join('')}Z`
const places: [string, number, number, 'sea' | 'land'][] = [['Atlantic Ocean', 18.31, -33.955, 'sea'], ['False Bay', 18.51, -34.16, 'sea'], ['Table Bay', 18.44, -33.88, 'sea'], ['Table Mountain', 18.41, -33.963, 'land'], ['Cape Point', 18.478, -34.335, 'land'], ['Airport', 18.6, -33.97, 'land']]
interface View { x: number; y: number; w: number }

interface Props {
  homes: Home[]
  active?: string | null
  label: string
  /** The width of the view, in map units, when there is only one pin. */
  close?: number
  /** Pins open a card, even when there is only one. */
  browse?: boolean
  /** Choosing a place instead of browsing homes. */
  onPlace?: (p: { lat: number; lon: number }) => void
}

export default function HomeMap({ homes, active, label, close = 60, browse, onPlace }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<[number, number]>([0, 0])
  const [moved, setMoved] = useState<View | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const drag = useRef<{ x: number; y: number; view: View; far: boolean } | null>(null)
  const [w, h] = size
  const key = homes.map((x) => `${x.id}${x.lat}${x.lon}`).sort().join()
  useEffect(() => {
    const el = box.current!
    const read = () => setSize([el.clientWidth, el.clientHeight])
    read()
    const o = new ResizeObserver(read)
    o.observe(el)
    return () => o.disconnect()
  }, [])
  useEffect(() => { if (!onPlace) { setMoved(null); setPicked(null) } }, [key, onPlace])

  const fit = useMemo<View>(() => {
    const pts = homes.length ? homes.map((x) => project(x.lon, x.lat)) : [project(18.38, -33.9), project(18.48, -34.12)]
    const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))]
    const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))]
    const pad = Math.min(0.42, 70 / Math.max(1, w))
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(close, (x1 - x0) / (1 - 2 * pad), ((y1 - y0) / (1 - 2 * Math.min(0.42, 60 / Math.max(1, h)))) * (w / Math.max(1, h))) }
  }, [homes, w, h, close])
  const view = moved ?? fit
  const k = w / view.w
  const at = (lon: number, lat: number) => { const [x, y] = project(lon, lat); return [(x - view.x) * k + w / 2, (y - view.y) * k + h / 2] as const }
  const limit = (v: View): View => ({ x: Math.max(-40, Math.min(300, v.x)), y: Math.max(-40, Math.min(500, v.y)), w: Math.max(18, Math.min(500, v.w)) })
  const zoom = (f: number) => setMoved(limit({ ...view, w: view.w * f }))

  const down = (e: PointerEvent) => { if (e.button === 0) drag.current = { x: e.clientX, y: e.clientY, view, far: false } }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y]
    if (!d.far && Math.hypot(dx, dy) < 5) return
    if (!d.far) { d.far = true; e.currentTarget.setPointerCapture(e.pointerId) }
    setMoved(limit({ ...d.view, x: d.view.x - dx / k, y: d.view.y - dy / k }))
  }
  const up = (e: PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d || d.far) return
    if (onPlace) {
      const r = box.current!.getBoundingClientRect()
      setMoved(view)
      const p = unproject((e.clientX - r.left - w / 2) / k + view.x, (e.clientY - r.top - h / 2) / k + view.y)
      onPlace({ lat: Number(p.lat.toFixed(4)), lon: Number(p.lon.toFixed(4)) })
    } else setPicked(null)
  }

  // Prices are shown where they fit. Homes that would overlap another price become dots until you zoom in.
  const placed: [number, number][] = []
  const first = (id: string) => (id === picked || id === active ? 0 : 1)
  const pins = [...homes].sort((a, b) => first(a.id) - first(b.id) || b.price - a.price).map((home) => {
    const [x, y] = at(home.lon, home.lat)
    const full = first(home.id) === 0 || !placed.some(([px, py]) => Math.abs(px - x) < 82 && Math.abs(py - y) < 36)
    if (full) placed.push([x, y])
    return { home, x, y, full }
  }).filter((p) => p.x > -40 && p.x < w + 40 && p.y > -10 && p.y < h + 40)
  const alone = !!onPlace || (homes.length === 1 && !browse)
  const card = homes.find((x) => x.id === picked)

  return (
    <div ref={box} className={s.map} role="region" aria-label={label} data-place={!!onPlace || undefined}>
      {w > 0 && (
        <>
          <svg width={w} height={h} aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }}>
            <g transform={`translate(${w / 2 - view.x * k} ${h / 2 - view.y * k}) scale(${k})`}><path d={land} className={s.land} vectorEffect="non-scaling-stroke" /></g>
            {places.map(([name, lon, lat, kind]) => { const [x, y] = at(lon, lat); return <g key={name} className={s[kind]}>{name === 'Table Mountain' && <path d={`M${x - 26} ${y - 16}l9-13h34l9 13z`} />}<text x={x} y={y} textAnchor="middle">{name}</text></g> })}
          </svg>
          {pins.map(({ home, x, y, full }) => alone
            ? <span key={home.id} className={s.pin} data-full style={{ left: x, top: y }}>{home.price ? randShort(home.price) : home.name || 'New home'}</span>
            : <button key={home.id} className={s.pin} data-full={full || undefined} data-active={first(home.id) === 0 || undefined} style={{ left: x, top: y }} aria-label={`${home.name}, ${home.suburb}, ${rand(home.price)}`} aria-expanded={picked === home.id} onClick={() => setPicked(picked === home.id ? null : home.id)}>{full && randShort(home.price)}</button>)}
          <div className={s.tools}><button aria-label="Zoom in" onClick={() => zoom(0.6)}><Plus size={20} /></button><button aria-label="Zoom out" onClick={() => zoom(1 / 0.6)}><Minus size={20} /></button><button aria-label="Show all homes" disabled={!moved} onClick={() => setMoved(null)}><Scan size={19} /></button></div>
          {card && <div className={s.card}><Photo {...card.photos[0]} alt="" sizes="7rem" /><div><Link to={`/homes/${card.id}`}>{card.name}</Link><p>{card.type}, {card.suburb}</p><strong>{rand(card.price)}</strong></div></div>}
          <p className={s.note}>Simplified map</p>
        </>
      )}
    </div>
  )
}

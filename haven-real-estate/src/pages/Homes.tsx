import { List, Map as MapIcon, Search, SlidersHorizontal } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import HomeCard from '../components/HomeCard'
import HomeMap from '../components/HomeMap'
import { features, regions, types, type HomeType, type Region } from '../data/types'
import { applyFilters, prices, sizes, sorts, useFilters, type Sort } from '../lib/filters'
import { plural, randShort } from '../lib/format'
import { usePageMeta } from '../lib/usePageMeta'
import { useHomes } from '../store/haven'
import s from './Homes.module.css'

export default function Homes() {
  usePageMeta('Homes for sale', 'Search homes for sale in Cape Town by price, type, area and size.')
  const homes = useHomes()
  const { filters: f, set, clear } = useFilters()
  const [params, setParams] = useSearchParams()
  const onMap = params.has('map')
  const [active, setActive] = useState<string | null>(null)
  const extra = f.features.length + (f.size ? 1 : 0) + (f.sold ? 1 : 0) + (f.min ? 1 : 0)
  const [more, setMore] = useState(extra > 0)
  const found = useMemo(() => applyFilters(homes, f), [homes, params]) // eslint-disable-line react-hooks/exhaustive-deps
  const any = !!(f.q || f.type || f.region || f.max || f.beds || extra)
  const view = (map: boolean) => { setParams((p) => { const n = new URLSearchParams(p); if (map) n.set('map', '1'); else n.delete('map'); return n }, { replace: true, preventScrollReset: true }) }

  return (
    <div className={s.page} data-map={onMap || undefined}>
      <section className={s.filters} aria-label="Search and filters">
        <label className={s.search}><Search size={19} aria-hidden="true" /><span className="sr">Search</span><input type="search" placeholder="Suburb, name or feature" value={f.q} onChange={(e) => set({ q: e.target.value })} /></label>
        <select aria-label="Type" value={f.type} onChange={(e) => set({ type: e.target.value as HomeType })}><option value="">Any type</option>{types.map((t) => <option key={t}>{t}</option>)}</select>
        <select aria-label="Area" value={f.region} onChange={(e) => set({ region: e.target.value as Region })}><option value="">All areas</option>{regions.map((t) => <option key={t}>{t}</option>)}</select>
        <select aria-label="Highest price" value={f.max} onChange={(e) => { const max = Number(e.target.value); set({ max, ...(max && f.min >= max ? { min: 0 } : {}) }) }}><option value={0}>No top price</option>{prices.map((p) => <option key={p} value={p}>Up to {randShort(p)}</option>)}</select>
        <select aria-label="Bedrooms" value={f.beds} onChange={(e) => set({ beds: Number(e.target.value) })}><option value={0}>Any bedrooms</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} or more bedrooms</option>)}</select>
        <button className="button" aria-expanded={more} aria-controls="more" onClick={() => setMore(!more)}><SlidersHorizontal size={18} aria-hidden="true" />More{extra > 0 && ` (${extra})`}</button>
        {more && (
          <div id="more" className={s.more}>
            <label>Lowest price<select value={f.min} onChange={(e) => { const min = Number(e.target.value); set({ min, ...(f.max && min >= f.max ? { max: 0 } : {}) }) }}><option value={0}>No lowest price</option>{prices.map((p) => <option key={p} value={p}>From {randShort(p)}</option>)}</select></label>
            <label>Floor area<select value={f.size} onChange={(e) => set({ size: Number(e.target.value) })}><option value={0}>Any size</option>{sizes.map((p) => <option key={p} value={p}>{p} m² or more</option>)}</select></label>
            <fieldset><legend>Must have</legend>{features.map((x) => <label key={x}><input type="checkbox" checked={f.features.includes(x)} onChange={() => set({ features: f.features.includes(x) ? f.features.filter((y) => y !== x) : [...f.features, x] })} />{x}</label>)}<label><input type="checkbox" checked={f.sold} onChange={() => set({ sold: !f.sold })} />Show sold homes too</label></fieldset>
          </div>
        )}
      </section>
      <div className={s.results}>
        <div className={s.list}>
          <div className={s.head}>
            <h1>{f.region || 'Cape Town'}</h1>
            <p role="status">{plural(found.length, 'home')}{any && <button onClick={clear}>Clear filters</button>}</p>
            <select aria-label="Sort" value={f.sort} onChange={(e) => set({ sort: e.target.value as Sort })}>{Object.entries(sorts).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </div>
          {found.length ? <div className={s.cards}>{found.map((h, i) => <HomeCard key={h.id} home={h} level="h2" eager={i < 2} onPoint={setActive} sizes="(max-width: 599px) 100vw, (max-width: 1099px) 50vw, 28vw" />)}</div> : <div className={s.none}><p>No home matches all of that. Try a wider price or fewer must-haves.</p><button className="button primary" onClick={clear}>Clear filters</button></div>}
        </div>
        <div className={s.map}><HomeMap homes={found} active={active} browse label="Map of homes" /></div>
      </div>
      <button className={`button primary ${s.switch}`} onClick={() => { view(!onMap); window.scrollTo(0, 0) }}>{onMap ? <><List size={19} aria-hidden="true" />List</> : <><MapIcon size={19} aria-hidden="true" />Map</>}</button>
    </div>
  )
}

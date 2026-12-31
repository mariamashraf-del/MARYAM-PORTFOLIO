import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { plural } from '../lib/format'
import s from './DataTable.module.css'

export interface Column<T> { key: string; label: string; cell: (row: T) => ReactNode; sort?: (row: T) => string | number; end?: boolean; date?: boolean }
interface Props<T> {
  rows: T[]
  columns: Column<T>[]
  id: (row: T) => string
  /** The text that search looks through. */
  text: (row: T) => string
  search: string
  noun: string
  sorted: string
  children?: ReactNode
}
const SIZE = 12

/** Reads and writes one table's state in the URL, so that a view can be linked to and survives a reload. */
export function useQuery() {
  const [params, setParams] = useSearchParams()
  return {
    get: (key: string) => params.get(key) ?? '',
    set: (values: Record<string, string>) => setParams((p) => { const n = new URLSearchParams(p); if (!('page' in values) && !('open' in values)) n.delete('page'); for (const [k, v] of Object.entries(values)) if (v) n.set(k, v); else n.delete(k); return n }, { replace: true, preventScrollReset: true }),
    clear: () => setParams({}, { replace: true, preventScrollReset: true }),
  }
}

export default function DataTable<T>({ rows, columns, id, text, search, noun, sorted, children }: Props<T>) {
  const query = useQuery()
  const q = query.get('q')
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const found = words.length ? rows.filter((r) => { const t = text(r).toLowerCase(); return words.every((w) => t.includes(w)) }) : rows
  const wanted = query.get('sort') || sorted
  const down = wanted.startsWith('-')
  const by = columns.find((c) => c.key === wanted.replace('-', '') && c.sort) ?? columns.find((c) => c.key === sorted.replace('-', ''))!
  const ordered = [...found].sort((a, b) => { const x = by.sort!(a); const y = by.sort!(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * (down ? -1 : 1) })
  const pages = Math.max(1, Math.ceil(ordered.length / SIZE))
  const page = Math.max(1, Math.min(pages, Math.floor(Number(query.get('page'))) || 1))
  const shown = ordered.slice((page - 1) * SIZE, page * SIZE)
  const sortBy = (c: Column<T>) => query.set({ sort: by.key === c.key ? `${down ? '' : '-'}${c.key}` : c.end ? `-${c.key}` : c.key })

  return (
    <>
      <div className={s.tools}>
        <label className={s.search}><Search size={18} aria-hidden="true" /><span className="sr">{search}</span><input type="search" placeholder={search} value={q} onChange={(e) => query.set({ q: e.target.value })} /></label>
        {children}
        <label className={s.sorter}><span className="sr">Sort by</span><select value={wanted} onChange={(e) => query.set({ sort: e.target.value })}>{columns.filter((c) => c.sort).flatMap((c) => [<option key={c.key} value={c.key}>{c.label}, {c.end ? 'low to high' : c.date ? 'earliest first' : 'A to Z'}</option>, <option key={`-${c.key}`} value={`-${c.key}`}>{c.label}, {c.end ? 'high to low' : c.date ? 'latest first' : 'Z to A'}</option>])}</select></label>
      </div>
      <p className={s.count} role="status">{plural(found.length, noun)}</p>
      {shown.length === 0 ? <div className={s.empty}><p>No {noun}s match.</p><button className="button" onClick={query.clear}>Clear search and filters</button></div> : (
        <table className={s.table}>
          <thead><tr>{columns.map((c) => <th key={c.key} scope="col" className={c.end ? s.end : undefined} aria-sort={by.key === c.key ? (down ? 'descending' : 'ascending') : undefined}>{c.sort ? <button onClick={() => sortBy(c)}>{c.label}{by.key !== c.key ? <ArrowUpDown size={14} aria-hidden="true" /> : down ? <ArrowDown size={14} aria-hidden="true" /> : <ArrowUp size={14} aria-hidden="true" />}</button> : c.label}</th>)}</tr></thead>
          <tbody>{shown.map((r) => <tr key={id(r)}>{columns.map((c, i) => (i === 0 ? <th key={c.key} scope="row">{c.cell(r)}</th> : <td key={c.key} data-label={c.label} className={c.end ? s.end : undefined}>{c.cell(r)}</td>))}</tr>)}</tbody>
        </table>
      )}
      {pages > 1 && (
        <nav className={s.pages} aria-label="Pages">
          <button className="button" disabled={page === 1} onClick={() => query.set({ page: page === 2 ? '' : String(page - 1) })}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button className="button" disabled={page === pages} onClick={() => query.set({ page: String(page + 1) })}>Next</button>
        </nav>
      )}
    </>
  )
}

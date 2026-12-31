import { Download, Printer } from 'lucide-react'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import ScopeBar from '../components/ScopeBar'
import { fromIndex, sayDay } from '../lib/dates'
import { download, toCsv } from '../lib/files'
import { buildReport, reports, type ReportKey } from '../lib/reports'
import { usePageMeta } from '../lib/usePageMeta'
import { useScope } from '../lib/useScope'
import { useWorkspace } from '../store/workspace'
import s from './pages.module.css'

export default function Reports() {
  usePageMeta('Reports', 'Revenue, customer, segment and project reports to read, print or download.')
  const data = useWorkspace((st) => st.data)
  const scope = useScope()
  const [params, setParams] = useSearchParams()
  const key = (params.get('report') ?? '') in reports ? (params.get('report') as ReportKey) : 'revenue'
  const { customers, range } = scope
  const report = useMemo(() => buildReport(key, data, customers, range), [key, data, customers, range])
  const show = (cell: string | number, i: number) => (typeof cell === 'number' && report.format[i] ? report.format[i](cell) : cell)
  const filters = [scope.plan, scope.region].filter(Boolean).join(', ')
  const save = () => download(`nexora-${key}-${fromIndex(range.from)}-to-${fromIndex(range.to)}.csv`, toCsv([report.head, ...report.rows, ...(report.total ? [report.total] : [])]))

  return (
    <>
      <ScopeBar title="Reports" scope={scope} />
      <div className={`page ${s.report}`}>
        <nav className={`${s.pick} noprint`} aria-label="Report">
          {Object.entries(reports).map(([k, label]) => <button key={k} aria-current={k === key || undefined} onClick={() => setParams((p) => { const n = new URLSearchParams(p); n.set('report', k); return n }, { replace: true, preventScrollReset: true })}>{label}</button>)}
        </nav>
        <article>
          <div className={s.reportHead}>
            <div><h2>{report.title}</h2><p>{report.about}</p><p className={s.soft}>{scope.label}{filters && `. Only ${filters}`}</p></div>
            <div className={`${s.actions} noprint`}><button className="button primary" onClick={save} disabled={!report.rows.length}><Download size={18} aria-hidden="true" />Download CSV</button><button className="button" onClick={() => window.print()}><Printer size={18} aria-hidden="true" />Print</button></div>
          </div>
          {report.rows.length === 0 ? <p className={s.soft}>Nothing to report for this period and these filters.</p> : (
            <div className={s.sheet} tabIndex={0} role="region" aria-label={`${report.title} report`}>
              <table>
                <thead><tr>{report.head.map((h, i) => <th key={h} scope="col" data-end={!!report.format[i] || undefined}>{h}</th>)}</tr></thead>
                <tbody>{report.rows.map((r, k) => <tr key={k}>{r.map((c, i) => (i === 0 ? <th key={i} scope="row">{c}</th> : <td key={i} data-end={!!report.format[i] || undefined}>{show(c, i)}</td>))}</tr>)}</tbody>
                {report.total && <tfoot><tr>{report.total.map((c, i) => (i === 0 ? <th key={i} scope="row">{c}</th> : <td key={i} data-end={!!report.format[i] || undefined}>{show(c, i)}</td>))}</tr></tfoot>}
              </table>
            </div>
          )}
          <p className={s.printed}>Nexora demo data, {sayDay(fromIndex(scope.now))}</p>
        </article>
      </div>
    </>
  )
}

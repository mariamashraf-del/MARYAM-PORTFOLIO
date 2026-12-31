import { useMemo } from 'react'
import { Link } from 'react-router'
import Bars from '../charts/Bars'
import ChartFrame from '../charts/ChartFrame'
import Series from '../charts/Series'
import Spark from '../charts/Spark'
import AlertList from '../components/AlertList'
import Delta from '../components/Delta'
import MoveList from '../components/MoveList'
import ScopeBar from '../components/ScopeBar'
import { plans } from '../data/types'
import { getAlerts } from '../lib/alerts'
import { fromIndex, sayDay, sayShort, today } from '../lib/dates'
import { num, pct, plural, signed, usd, usdShort } from '../lib/format'
import { days, movements, mrrAt, mrrByPlan, mrrOf, netRetention, payingAt, previous, sessionsIn, sumMoves } from '../lib/metrics'
import { usePageMeta } from '../lib/usePageMeta'
import { useScope, useScopedPath } from '../lib/useScope'
import { useWorkspace } from '../store/workspace'
import s from './pages.module.css'

export default function Overview() {
  usePageMeta('Nexora', 'Recurring revenue, customers, retention and use for any period, in one connected workspace.')
  const data = useWorkspace((st) => st.data)
  const scope = useScope()
  const keep = useScopedPath()
  const { range, customers, prices } = scope
  const m = useMemo(() => {
    const before = previous(range)
    const end = mrrAt(customers, range.to, prices)
    const start = mrrAt(customers, range.from - 1, prices)
    const step = Math.max(1, Math.floor(days(range) / 90))
    const points: number[] = []
    for (let i = range.to; i >= range.from; i -= step) points.unshift(i)
    const dozen = Array.from({ length: 12 }, (_, k) => ({ from: Math.round(range.from + (k * days(range)) / 12), to: Math.round(range.from + ((k + 1) * days(range)) / 12) - 1 }))
    const moved = movements(customers, range, prices)
    return {
      end, start, points, mrr: points.map((i) => mrrAt(customers, i, prices)), moved, sums: sumMoves(moved),
      paying: payingAt(customers, range.to), payingBefore: payingAt(customers, range.from - 1), payingTrend: dozen.map((d) => payingAt(customers, d.to)),
      kept: netRetention(customers, range, prices), keptBefore: netRetention(customers, before, prices),
      sessions: sessionsIn(customers, range), sessionsBefore: sessionsIn(customers, before),
      sessionTrend: dozen.map((d) => (d.to < d.from ? 0 : sessionsIn(customers, d) / days(d))),
      byPlan: mrrByPlan(customers, range.to, prices),
      largest: customers.map((c) => [c, mrrOf(c, range.to, prices)] as const).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5),
    }
  }, [customers, prices, range])
  const alerts = useMemo(() => getAlerts(data, today()).filter((a) => a.tone === 'bad' || a.tone === 'warn').filter((a) => !data.read.includes(a.id)), [data])
  const since = `since ${sayShort(range.from - 1)}`
  const against = `against the ${days(range)} days before`
  const target = data.settings.target
  const whole = !scope.plan && !scope.region

  return (
    <>
      <ScopeBar title="Overview" scope={scope} />
      <div className="page">
        <section className={s.lead}>
          <div className={s.hero}>
            <h2>Monthly recurring revenue</h2>
            <p className={s.figure}>{usd(m.end)}</p>
            <p><Delta value={m.start ? m.end / m.start - 1 : m.end ? 1 : 0} text={m.start ? `${usd(Math.abs(m.end - m.start))}, ${pct(Math.abs(m.end / m.start - 1))}` : usd(m.end)} since={since} /></p>
            {whole && <p className={s.soft}>{m.end >= target ? `${usd(m.end - target)} above the ${usdShort(target)} target` : `${usd(target - m.end)} to go to the ${usdShort(target)} target`}</p>}
          </div>
          <ChartFrame title="Revenue over the period" table={{ head: ['Day', 'Monthly revenue'], rows: m.points.map((i, k) => [sayDay(i), usd(m.mrr[k])]) }}>
            <Series kind="line" area label="Monthly recurring revenue" names={m.points.map((i) => sayDay(i))} axis={m.points.map((i) => sayShort(i))} format={usd} tick={usdShort}
              series={[{ label: 'Monthly revenue', color: 'var(--s1)', values: m.mrr }]} target={whole ? { value: target, label: `Target ${usdShort(target)}` } : undefined} />
          </ChartFrame>
        </section>

        <section className={s.kpis} aria-label="Key figures">
          <div><h3>Paying customers</h3><p>{num(m.paying)}<Spark values={m.payingTrend} /></p><Delta value={m.paying - m.payingBefore} text={num(Math.abs(m.paying - m.payingBefore))} since={since} /></div>
          <div><h3>Net revenue kept</h3><p>{m.kept === null ? 'No data' : pct(m.kept)}</p>{m.kept !== null && m.keptBefore !== null ? <Delta value={m.kept - m.keptBefore} text={`${Math.abs((m.kept - m.keptBefore) * 100).toFixed(1)} points`} since={against} /> : <span className={s.soft}>From customers who were already paying</span>}</div>
          <div><h3>Sessions</h3><p>{num(m.sessions)}<Spark values={m.sessionTrend} /></p><Delta value={m.sessionsBefore ? m.sessions / m.sessionsBefore - 1 : 0} text={pct(Math.abs(m.sessionsBefore ? m.sessions / m.sessionsBefore - 1 : 0))} since={against} /></div>
          <div><h3>Revenue lost</h3><p>{usd(-m.sums.Churn - m.sums.Contraction)}</p><span className={s.soft}>{plural(m.moved.filter((x) => x.move === 'Churn').length, 'customer')} left, {m.moved.filter((x) => x.move === 'Contraction').length} cut back</span></div>
        </section>

        <div className={s.three}>
          <section>
            <div className={s.title}><h2>What changed</h2><span>{signed(m.end - m.start, usd)}</span></div>
            <MoveList list={m.moved.slice(0, 6)} />
            {m.moved.length > 6 && <Link className={s.more} to={keep('/analytics')}>All {m.moved.length} changes in Analytics</Link>}
          </section>
          <section>
            <div className={s.title}><h2>Needs attention</h2><span>As of {sayDay(fromIndex(scope.now))}</span></div>
            {alerts.length ? <AlertList list={alerts.slice(0, 5)} /> : <p className={s.soft}>Nothing unread. All clear.</p>}
            {alerts.length > 5 && <Link className={s.more} to="/notifications">All {alerts.length} in Notifications</Link>}
          </section>
          <div className={s.stack}>
            <section>
              <div className={s.title}><h2>Revenue by plan</h2><span>{sayShort(range.to)}</span></div>
              <Bars rows={plans.map((p) => ({ label: p, value: m.byPlan[p] }))} format={usd} note={(v) => pct(m.end ? v / m.end : 0, 0)} />
            </section>
            <section>
              <div className={s.title}><h2>Largest customers</h2><span>{sayShort(range.to)}</span></div>
              <ul className={s.largest}>{m.largest.map(([c, v]) => <li key={c.id}><Link to={`/customers?open=${c.id}`}>{c.name}</Link><span>{pct(v / m.end, 0)}</span><strong>{usd(v)}</strong></li>)}</ul>
            </section>
          </div>
        </div>
      </div>
    </>
  )
}

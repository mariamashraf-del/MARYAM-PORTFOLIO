import { useMemo } from 'react'
import Bars from '../charts/Bars'
import ChartFrame from '../charts/ChartFrame'
import Cohorts from '../charts/Cohorts'
import Series from '../charts/Series'
import MoveList from '../components/MoveList'
import ScopeBar from '../components/ScopeBar'
import { channels, plans, regions } from '../data/types'
import { sayDay } from '../lib/dates'
import { num, pct, signed, usd, usdShort } from '../lib/format'
import { buckets, cohorts, days, grainFor, moves, movements, mrrAt, mrrByPlan, sessionsIn, sumMoves } from '../lib/metrics'
import { usePageMeta } from '../lib/usePageMeta'
import { useScope } from '../lib/useScope'
import s from './pages.module.css'

const planColor = ['var(--s1)', 'var(--s2)', 'var(--s3)']

export default function Analytics() {
  usePageMeta('Analytics', 'Where revenue came from, which customers stayed and how much they use the product.')
  const scope = useScope()
  const { range, customers, prices } = scope
  const m = useMemo(() => {
    const parts = buckets(range)
    const all = movements(customers, range, prices)
    const end = mrrAt(customers, range.to, prices)
    return {
      parts, all, total: sumMoves(all), end,
      moved: parts.map((b) => sumMoves(movements(customers, b, prices))),
      plans: parts.map((b) => mrrByPlan(customers, b.to, prices)),
      // A day's average, so that a shorter first or last part doesn't look like a drop.
      sessions: parts.map((b) => sessionsIn(customers, b) / days(b)),
      earlier: parts.map((b) => sessionsIn(customers, { from: b.from - days(range), to: b.to - days(range) }) / days(b)),
      regions: regions.map((r) => ({ label: r, value: mrrAt(customers.filter((c) => c.region === r), range.to, prices) })).sort((a, b) => b.value - a.value),
      channels: channels.map((r) => ({ label: r, value: mrrAt(customers.filter((c) => c.channel === r), range.to, prices) })).sort((a, b) => b.value - a.value),
      cohorts: cohorts(customers, range.to),
    }
  }, [customers, prices, range])
  const names = m.parts.map((b) => b.label)
  const axis = m.parts.map((b) => b.short)
  const grain = grainFor(range)
  const moveKeys = moves.map((k) => ({ label: k, color: `var(--m-${k.toLowerCase()})` }))
  const net = moves.reduce((n, k) => n + m.total[k], 0)
  const share = (v: number) => pct(m.end ? v / m.end : 0, 0)

  return (
    <>
      <ScopeBar title="Analytics" scope={scope} />
      <div className="page">
        <section className={s.split}>
          <ChartFrame title="Revenue gained and lost" note={`Net ${signed(net, usd)} a month, by ${grain}`} legend={moveKeys}
            table={{ head: ['Period', ...moves, 'Net'], rows: m.parts.map((b, i) => [b.label, ...moves.map((k) => usd(m.moved[i][k])), signed(moves.reduce((n, k) => n + m.moved[i][k], 0), usd)]) }}>
            <Series kind="columns" height={320} label="Revenue gained and lost" names={names} axis={axis} format={(n) => signed(n, usd)} tick={usdShort} total="Net" series={moveKeys.map((k) => ({ ...k, values: m.moved.map((x) => x[k.label as 'New']) }))} />
          </ChartFrame>
          <section>
            <div className={s.title}><h2>Largest changes</h2></div>
            <MoveList list={[...m.all].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 5)} />
          </section>
        </section>

        <section className={s.two}>
          <ChartFrame title="Revenue by plan" note="At the end of each point" legend={plans.map((p, i) => ({ label: p, color: planColor[i], line: true }))}
            table={{ head: ['Period', ...plans, 'Total'], rows: m.parts.map((b, i) => [b.label, ...plans.map((p) => usd(m.plans[i][p])), usd(plans.reduce((n, p) => n + m.plans[i][p], 0))]) }}>
            <Series kind="line" label="Revenue by plan" names={m.parts.map((b) => sayDay(b.to))} axis={axis} format={usd} tick={usdShort} total="Total" series={plans.map((p, i) => ({ label: p, color: planColor[i], values: m.plans.map((x) => x[p]) }))} />
          </ChartFrame>
          <ChartFrame title="Sessions a day" note={`${grain === 'day' ? 'Each day' : `Average by ${grain}`}, with the ${days(range)} days before`} legend={[{ label: 'This period', color: 'var(--s1)', line: true }, { label: 'Period before', color: 'var(--axis)', line: true }]}
            table={{ head: ['Period', 'Sessions a day', 'Period before'], rows: m.parts.map((b, i) => [b.label, num(m.sessions[i]), num(m.earlier[i])]) }}>
            <Series kind="line" label="Sessions a day" names={names} axis={axis} format={num} tick={(n) => (n >= 10000 ? `${n / 1000}K` : num(n))} series={[{ label: 'This period', color: 'var(--s1)', values: m.sessions }, { label: 'Period before', color: 'var(--axis)', values: m.earlier, quiet: true }]} />
          </ChartFrame>
        </section>

        <section className={s.split}>
          <div>
            <div className={s.title}><h2>Customers who stayed</h2><span>Up to {sayDay(range.to)}</span></div>
            <p className={s.lede}>Of the customers who joined in each quarter, how many were still paying at the end of each quarter since.</p>
            <Cohorts rows={m.cohorts} />
          </div>
          <div className={s.stack}>
            <section><div className={s.title}><h2>By region</h2></div><Bars rows={m.regions} format={usd} note={share} /></section>
            <section><div className={s.title}><h2>By how they found us</h2></div><Bars rows={m.channels} format={usd} note={share} /></section>
          </div>
        </section>
      </div>
    </>
  )
}

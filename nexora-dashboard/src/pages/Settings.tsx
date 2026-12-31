import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import { Confirm } from '../components/Dialog'
import Field from '../components/Field'
import { alertKinds, plans, type AlertKind, type Plan } from '../data/types'
import { today, toIndex } from '../lib/dates'
import { signed, usd } from '../lib/format'
import { mrrAt } from '../lib/metrics'
import { usePageMeta } from '../lib/usePageMeta'
import { focusError, whole } from '../lib/validate'
import { useWorkspace, type Theme } from '../store/workspace'
import s from './pages.module.css'

const themes: [Theme, string][] = [['system', 'Same as this device'], ['light', 'Light'], ['dark', 'Dark']]

export default function Settings() {
  usePageMeta('Settings', 'Workspace name, prices, target, notifications and theme.')
  const { settings } = useWorkspace((st) => st.data)
  // Undo and reset replace the settings, so the form starts again from them.
  return <SettingsForm key={JSON.stringify([settings.workspace, settings.prices, settings.target])} />
}

function SettingsForm() {
  const { data, theme, setTheme, setSettings, reset } = useWorkspace()
  const { settings, customers } = data
  const [v, setV] = useState({ workspace: settings.workspace, target: String(settings.target), ...Object.fromEntries(plans.map((p) => [p, String(settings.prices[p])])) } as Record<'workspace' | 'target' | Plan, string>)
  const [tried, setTried] = useState(false)
  const [asking, setAsking] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const { hash } = useLocation()
  useEffect(() => { if (hash === '#alerts') document.getElementById('alerts')?.scrollIntoView() }, [hash])

  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  const errors: Partial<typeof v> = {}
  if (!v.workspace.trim()) errors.workspace = 'Enter a name.'
  const target = whole(v.target)
  if (!target) errors.target = 'Enter a whole number above 0.'
  const prices = Object.fromEntries(plans.map((p) => { const n = whole(v[p]); if (!n || n > 1000) errors[p] = 'Enter a whole number from 1 to 1,000.'; return [p, n ?? 0] })) as Record<Plan, number>
  const e = tried ? errors : {}
  const now = toIndex(today())
  const change = plans.some((p) => errors[p]) ? 0 : mrrAt(customers, now, prices) - mrrAt(customers, now, settings.prices)
  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    setTried(true)
    if (Object.keys(errors).length) return focusError(form.current)
    setSettings({ workspace: v.workspace.trim(), target: target!, prices })
  }

  return (
    <div className="page">
      <div className={s.top}><h1>Settings</h1></div>
      <form ref={form} className={s.settings} onSubmit={submit} noValidate>
        <section>
          <div><h2>Workspace</h2><p>The target is the dashed line on the revenue chart.</p></div>
          <div className={s.fields}>
            <Field label="Name" error={e.workspace}><input value={v.workspace} maxLength={40} onChange={set('workspace')} /></Field>
            <Field label="Monthly revenue target, in dollars" error={e.target}><input inputMode="numeric" value={v.target} onChange={set('target')} /></Field>
          </div>
        </section>
        <section>
          <div><h2>Prices</h2><p>Dollars a seat, each month. A new price applies to all customers and to past revenue too, so you can compare pricing ideas.</p></div>
          <div className={s.fields}>
            {plans.map((p) => <Field key={p} label={p} error={e[p]}><input inputMode="numeric" value={v[p]} onChange={set(p)} /></Field>)}
            {change !== 0 && <p role="status">These prices make monthly revenue {usd(mrrAt(customers, now, prices))}, or {signed(change, usd)}.</p>}
          </div>
        </section>
        <div className={s.save}><button className="button primary">Save workspace and prices</button></div>
      </form>
      <div className={s.settings}>
        <section id="alerts">
          <div><h2>Notifications</h2><p>Saved as soon as you change them.</p></div>
          <div>{Object.entries(alertKinds).map(([k, label]) => <label key={k} className={s.check}><input type="checkbox" checked={settings.alerts[k as AlertKind]} onChange={(x) => setSettings({ alerts: { ...settings.alerts, [k]: x.target.checked } })} />{label}</label>)}</div>
        </section>
        <section>
          <div><h2>Theme</h2></div>
          <div role="radiogroup" aria-label="Theme">{themes.map(([k, label]) => <label key={k} className={s.check}><input type="radio" name="theme" checked={theme === k} onChange={() => setTheme(k)} />{label}</label>)}</div>
        </section>
        <section>
          <div><h2>Demo data</h2><p>Everything you add or change is kept in this browser only. There is no account and no server.</p></div>
          <div><button className="button danger" onClick={() => setAsking(true)}>Restore demo data</button></div>
        </section>
      </div>
      {asking && <Confirm title="Restore the demo data?" action="Restore" onClose={() => setAsking(false)} onConfirm={reset}><p>Your customers, projects, people, prices and read notifications go back to how they were at the start.</p></Confirm>}
    </div>
  )
}

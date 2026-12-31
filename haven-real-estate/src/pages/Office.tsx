import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import Confirm from '../components/Confirm'
import Photo from '../components/Photo'
import { getAgent } from '../data/agents'
import { enquiryStates, statuses, type Enquiry, type EnquiryState, type Home, type Status } from '../data/types'
import { sayDate, sayDay } from '../lib/dates'
import { num, plural, rand, randShort } from '../lib/format'
import { usePageMeta } from '../lib/usePageMeta'
import { useHaven, useHomes } from '../store/haven'
import s from './Office.module.css'

export default function Office() {
  usePageMeta('Office', 'Manage homes and enquiries.')
  const homes = useHomes()
  const { enquiries, saveHome, removeHome, setEnquiry, removeEnquiry, reset } = useHaven()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'enquiries' ? 'enquiries' : 'homes'
  const set = (k: string, v: string) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n }, { replace: true, preventScrollReset: true })
  const [q, status, state] = ['q', 'status', 'state'].map((k) => params.get(k) ?? '')
  const [asking, setAsking] = useState<{ home?: Home; enquiry?: Enquiry; all?: true } | null>(null)
  const selling = homes.filter((h) => h.status === 'For sale')
  const fresh = enquiries.filter((e) => e.state === 'New').length
  const shown = homes.filter((h) => (!status || h.status === status) && `${h.name} ${h.suburb} ${h.type} ${getAgent(h.agent)?.name}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => b.listed.localeCompare(a.listed))
  const inbox = enquiries.filter((e) => !state || e.state === state)

  return (
    <div className="page">
      <p className={s.demo}>Demo office: there is no login, so anyone can open this page. Changes are saved in this browser only.</p>
      <div className={s.top}><h1>Office</h1><Link className="button sign" to="/office/new"><Plus size={19} aria-hidden="true" />Add a home</Link></div>
      <dl className={s.sums}>
        <div><dt>For sale</dt><dd>{num(selling.length)}</dd></div><div><dt>Together worth</dt><dd>{randShort(selling.reduce((n, h) => n + h.price, 0))}</dd></div><div><dt>Under offer</dt><dd>{num(homes.filter((h) => h.status === 'Under offer').length)}</dd></div><div><dt>New enquiries</dt><dd>{num(fresh)}</dd></div>
      </dl>
      <div className={s.tabs} role="group" aria-label="Show"><button aria-pressed={tab === 'homes'} onClick={() => set('tab', '')}>Homes</button><button aria-pressed={tab === 'enquiries'} onClick={() => set('tab', 'enquiries')}>Enquiries{fresh > 0 && ` (${fresh} new)`}</button></div>

      {tab === 'homes' ? (
        <section aria-label="Homes">
          <div className={s.tools}><input type="search" aria-label="Search homes" placeholder="Name, suburb or agent" value={q} onChange={(e) => set('q', e.target.value)} /><select aria-label="Status" value={status} onChange={(e) => set('status', e.target.value)}><option value="">Every status</option>{statuses.map((x) => <option key={x}>{x}</option>)}</select><p role="status">{plural(shown.length, 'home')}</p></div>
          <ul className={s.homes}>
            {shown.map((h) => (
              <li key={h.id}>
                <Photo {...h.photos[0]} alt="" sizes="8rem" />
                <div><h2><Link to={`/homes/${h.id}`}>{h.name}</Link></h2><p className="soft">{h.type}, {h.suburb}</p></div>
                <p className={s.price}>{rand(h.price)}</p>
                <p className="soft">{getAgent(h.agent)?.name}<br />{sayDate(h.listed)}</p>
                <select aria-label={`Status of ${h.name}`} value={h.status} onChange={(e) => saveHome({ ...h, status: e.target.value as Status })}>{statuses.map((x) => <option key={x}>{x}</option>)}</select>
                <div className={s.icons}><Link to={`/office/${h.id}`} aria-label={`Edit ${h.name}`}><Pencil size={19} /></Link><button aria-label={`Delete ${h.name}`} onClick={() => setAsking({ home: h })}><Trash2 size={19} /></button></div>
              </li>
            ))}
          </ul>
          {!shown.length && <p className={s.none}>No homes match.</p>}
        </section>
      ) : (
        <section aria-label="Enquiries">
          <div className={s.tools}><select aria-label="State" value={state} onChange={(e) => set('state', e.target.value)}><option value="">All enquiries</option>{enquiryStates.map((x) => <option key={x}>{x}</option>)}</select><p role="status">{plural(inbox.length, 'enquiry', 'enquiries')}</p></div>
          {inbox.length ? (
            <ul className={s.inbox}>
              {inbox.map((e) => (
                <li key={e.id} data-new={e.state === 'New' || undefined}>
                  <div><h2>{e.name}</h2><p>{e.topic}{e.home && <> about <Link to={`/homes/${e.home.id}`}>{e.home.name}</Link></>}{e.region && `, ${e.region}`}</p><p className="soft">{sayDate(e.at)}, for {getAgent(e.agent)?.name ?? 'the office'}</p></div>
                  <div>{e.day && <p><strong>{sayDay(e.day)}, {e.part!.toLowerCase()}</strong></p>}{e.message && <p className={s.message}>{e.message}</p>}<p><a href={`mailto:${e.email}`}>{e.email}</a>{e.phone && <>, <a href={`tel:${e.phone.replace(/[^\d+]/g, '')}`}>{e.phone}</a></>}</p></div>
                  <select aria-label={`State of the enquiry from ${e.name}`} value={e.state} onChange={(x) => setEnquiry(e.id, x.target.value as EnquiryState)}>{enquiryStates.map((x) => <option key={x}>{x}</option>)}</select>
                  <div className={s.icons}><button aria-label={`Delete the enquiry from ${e.name}`} onClick={() => setAsking({ enquiry: e })}><Trash2 size={19} /></button></div>
                </li>
              ))}
            </ul>
          ) : <p className={s.none}>{enquiries.length ? 'None in this state.' : 'Nothing yet. Write to an agent from any home and it arrives here.'}</p>}
        </section>
      )}
      <button className={s.reset} onClick={() => setAsking({ all: true })}>Restore the demo homes</button>
      {asking?.home && <Confirm title={`Delete ${asking.home.name}?`} action="Delete home" onClose={() => setAsking(null)} onConfirm={() => removeHome(asking.home!.id)}>It disappears from the site and from saved homes. To keep a record, set it to Sold instead.</Confirm>}
      {asking?.enquiry && <Confirm title="Delete this enquiry?" action="Delete enquiry" onClose={() => setAsking(null)} onConfirm={() => removeEnquiry(asking.enquiry!.id)}>The message from {asking.enquiry.name} can’t be brought back.</Confirm>}
      {asking?.all && <Confirm title="Restore the demo homes?" action="Restore" onClose={() => setAsking(null)} onConfirm={reset}>Homes you added, your edits and all enquiries are removed. Saved homes stay.</Confirm>}
    </div>
  )
}

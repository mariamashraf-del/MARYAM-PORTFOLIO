import { Fragment, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { areas, features, homesCount, label, price, questions, roomsCount, types, when } from '../../shared/labels.ts'
import type { ChatState, Field, Lang, Match, Reason, Slot, Turn, Wish } from '../../shared/types.ts'
import { words } from './words.ts'

class Problem extends Error {}
async function api<T>(path: string, body?: unknown): Promise<T> {
  let r: Response
  try { r = await fetch(`/api${path}`, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) } catch { throw new Problem('other') }
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Problem(d.error ?? 'other')
  return d
}
const params = new URLSearchParams(location.search)

export function App() {
  const [lang, setLang] = useState<Lang>(() => (params.get('lang') === 'en' || localStorage.getItem('lang') === 'en' ? 'en' : 'ar'))
  const [chat, setChat] = useState<ChatState | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<Match | 'call' | null>(null)
  const t = words[lang]
  const end = useRef<HTMLDivElement>(null)
  const say = (e: unknown) => setError(t.errors[(e as Error).message] ?? t.errors.other)
  const keep = (id: string | null) => { const u = new URL(location.href); if (id) u.searchParams.set('chat', id); else u.searchParams.delete('chat'); history.replaceState(null, '', u) }

  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; document.title = t.name; localStorage.setItem('lang', lang) }, [lang, t])
  useEffect(() => { const id = params.get('chat'); if (id) api<ChatState>(`/chats/${id}?lang=${lang}`).then(setChat).catch((e) => { say(e); keep(null) }) }, [])
  const lastTurn = chat?.turns.at(-1)?.id
  useEffect(() => { end.current?.scrollTo({ top: 1e6 }) }, [lastTurn, busy])

  async function run(what: () => Promise<ChatState>, text = '') {
    if (busy !== null) return false
    setBusy(text); setError('')
    try { setChat(await what()); return true } catch (e) { say(e); return false } finally { setBusy(null) }
  }
  const send = (text: string) => run(async () => {
    const id = chat?.id ?? (await api<{ id: string }>('/chats', {})).id
    keep(id)
    return api(`/chats/${id}/messages`, { text, lang: /[\u0600-\u06ff]/.test(text) ? 'ar' : lang === 'ar' ? 'ar' : 'en' })
  }, text)
  const act = (path: string, body: object) => run(() => api(`/chats/${chat!.id}/${path}?lang=${lang}`, body))
  const swap = async () => { const l = lang === 'ar' ? 'en' : 'ar'; setLang(l); if (chat) await run(() => api(`/chats/${chat.id}?lang=${l}`)) }
  const restart = () => { setChat(null); setError(''); keep(null) }

  return (
    <>
      <header className="top"><a className="brand" href="/"><img src="/icon.svg" alt="" width="32" height="32" />{t.name}</a><button className="plain" lang={lang === 'ar' ? 'en' : 'ar'} onClick={swap}>{t.other}</button></header>
      <main className={chat ? 'talking' : 'first'}>
        <section className="talk">
          {chat ? <div className="turns" ref={end} role="log" tabIndex={0} aria-label={t.box}>{chat.turns.map((x, i) => <Bubble key={x.id} turn={x} lang={lang} last={i === chat.turns.length - 1 && busy === null} pick={(field, value) => act('answers', { field, value })} />)}{busy && <p className="buyer waiting" dir="auto">{busy}</p>}{busy !== null && <p className="wusla">{t.sending}</p>}</div> : <h1>{t.title}</h1>}
          <Box key={chat ? 'b' : 'a'} big={!chat} busy={busy !== null} lang={lang} send={send} />
          <p className="error" role="alert">{error}</p>
          {!chat && <div className="samples"><p>{t.examples}</p>{t.samples.map((s) => <button key={s} disabled={busy !== null} onClick={() => send(s)}>{s}</button>)}</div>}
          {!chat && <p className="concept">{t.concept}</p>}
        </section>
        {chat && <section className="found" aria-busy={busy !== null}>
          <Brief chat={chat} lang={lang} remove={(field, value) => act('remove', { field, value })} restart={restart} />
          <Results chat={chat} lang={lang} open={setOpen} relax={(r) => (r.to ? act('answers', { field: r.field, value: String(r.to) }) : act('remove', { field: r.field === 'wishes' ? 'musts' : r.field }))} />
          <p className="concept">{t.concept}</p>
        </section>}
      </main>
      {open && chat && <Panel key={open === 'call' ? 'call' : open.id} what={open} chat={chat} lang={lang} close={() => setOpen(null)} />}
    </>
  )
}

function Box({ big, busy, lang, send }: { big: boolean; busy: boolean; lang: Lang; send: (t: string) => Promise<boolean> }) {
  const [text, setText] = useState('')
  const t = words[lang]
  const go = async () => { const v = text.trim(); if (v && !busy) { setText(''); if (!(await send(v))) setText(v) } }
  return (
    <form className={big ? 'box big' : 'box'} onSubmit={(e) => { e.preventDefault(); go() }}>
      <label htmlFor="text" className={big ? 'hidden' : undefined}>{t.box}</label>
      <textarea id="text" dir="auto" rows={big ? 3 : 2} maxLength={600} placeholder={t.hint} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); go() } }} />
      <button className="main" disabled={busy || !text.trim()}>{busy ? t.sending : t.send}</button>
    </form>
  )
}

/** What was understood is marked in the buyer's own sentence. */
function Bubble({ turn, lang, last, pick }: { turn: Turn; lang: Lang; last: boolean; pick: (f: Field, v: string) => void }) {
  if (turn.from === 'buyer') {
    const out: ReactNode[] = []
    let at = 0
    for (const m of turn.marks ?? []) { out.push(turn.text!.slice(at, m.from), <mark key={m.from}>{turn.text!.slice(m.from, m.to)}</mark>); at = m.to }
    return <p className="buyer" dir="auto">{out.map((x, i) => <Fragment key={i}>{x}</Fragment>)}{turn.text!.slice(at)}</p>
  }
  const q = turn.question
  return <div className="wusla"><p dir="auto">{turn.say}</p>{q && <p className="ask">{questions[lang][q.field]}</p>}
    {q && last && <div className="options">{q.options.map((o) => <button key={o.value} onClick={() => pick(q.field, o.value)}>{label(q.field, o.value, lang)}<small>{homesCount(o.count, lang)}</small></button>)}<button onClick={() => pick(q.field, 'any')}>{words[lang].any}</button></div>}</div>
}

const ORDER: Field[] = ['purpose', 'types', 'areas', 'not_areas', 'bedrooms', 'size', 'budget_min', 'budget', 'stretch', 'floor', 'ready', 'installments', 'wishes']
function Brief({ chat, lang, remove, restart }: { chat: ChatState; lang: Lang; remove: (f: string, v?: string) => void; restart: () => void }) {
  const t = words[lang]
  const chips: { key: string; text: string; field: string; value?: string }[] = []
  for (const f of ORDER) {
    const v = chat.brief[f] as any
    if (v === undefined) continue
    if (f === 'wishes') for (const w of v as Wish[]) chips.push({ key: `w${w.quote}`, text: (w.feature ? features[lang][w.feature] : `“${w.quote}”`) + (w.must ? ` (${t.must})` : ''), field: f, value: w.quote })
    else for (const x of Array.isArray(v) ? v : [v]) chips.push({ key: f + x, text: label(f, x, lang), field: f, value: Array.isArray(v) ? x : undefined })
  }
  if (!chips.length) return null
  return <div className="brief"><h2>{t.brief}</h2><ul>{chips.map((c) => <li key={c.key}><span dir="auto">{c.text}</span><button aria-label={`${t.undo}: ${c.text}`} title={t.undo} onClick={() => remove(c.field, c.value)}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" /></svg></button></li>)}</ul><button className="plain" onClick={restart}>{t.clear}</button></div>
}

const Tick = ({ ok }: { ok: boolean }) => <svg className={ok ? 'tick ok' : 'tick'} viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d={ok ? 'M3 8.5l3.5 3.5L13 4.5' : 'M4 8h8'} /></svg>
const amount = (h: Match, lang: Lang) => <><b>{price(h.price, lang)}</b>{h.purpose === 'rent' && <small> {words[lang].month}</small>}</>

/** Homes down, wishes across: why one home stands above another can be seen at a glance. */
function Results({ chat, lang, open, relax }: { chat: ChatState; lang: Lang; open: (m: Match | 'call') => void; relax: (r: ChatState['relax'][number]) => void }) {
  const t = words[lang], and = lang === 'ar' ? '، ' : ', '
  const wishes = chat.brief.wishes ?? []
  const cell = (r?: Reason) => !r ? null : r.kind === 'feature' ? <span className={r.ok ? 'yes' : 'no'} title={r.text}><Tick ok={r.ok} /><span>{r.ok ? t.yes : t.no}</span></span> : r.kind === 'meaning' ? <q dir="auto">{r.text.replace(/\.$/, '')}</q> : <span className="no"><Tick ok={false} /><span>{t.no}</span></span>
  const change = (r: ChatState['relax'][number]) => { const w = t.relaxTo[r.field]; return typeof w === 'function' ? w(r.field === 'budget' ? price(r.to!, lang) : roomsCount(r.to!, lang)) : w }
  return <>
    {chat.relax.length > 0 && <div className="relax"><p>{t.relax}</p>{chat.relax.map((r) => <button key={r.field} onClick={() => relax(r)}>{change(r)}<small>{homesCount(r.gives, lang)}</small></button>)}</div>}
    {chat.matches.length > 0 && <>
      <div className="head"><h2>{t.results}</h2>{chat.total > chat.matches.length && <p>{t.shown(chat.matches.length)}</p>}</div>
      <table><thead><tr><th scope="col">{t.home}</th>{wishes.map((w) => <th key={w.quote} scope="col" dir="auto">{w.feature ? features[lang][w.feature] : w.quote}</th>)}<th><span className="hidden">{t.details}</span></th></tr></thead>
        <tbody>{chat.matches.map((h) => {
          const over = h.reasons.find((r) => r.kind === 'over_budget'), more = h.reasons.find((r) => r.kind === 'more_rooms')
          return <tr key={h.id}><th scope="row"><span className="what">{types[lang][h.type]}{and}{areas[lang][h.area]}</span><span className="price">{amount(h, lang)}</span><span className="facts">{roomsCount(h.bedrooms, lang)}{and}<bdi>{h.size} m²</bdi>{and}{t.floor(h.floor)}</span>{(over || more) && <span className="but">{[over && t.over(price(over.by, lang)), more && t.moreRooms(more.by)].filter(Boolean).join(and)}</span>}</th>
            {wishes.map((w) => <td key={w.quote} data-wish={w.feature ? features[lang][w.feature] : w.quote}>{cell(h.reasons.find((r) => 'wish' in r && r.wish === w.quote))}</td>)}
            <td className="go"><button onClick={() => open(h)} aria-label={`${t.details}: ${h.ref}`}>{t.details}</button></td></tr>
        })}</tbody></table></>}
    <div className="call"><p>{t.callText}</p><button onClick={() => open('call')}>{t.call}</button></div>
  </>
}

function useDialog(close: () => void): RefObject<HTMLDialogElement | null> {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; d.showModal(); const f = () => close(); d.addEventListener('close', f); return () => d.removeEventListener('close', f) }, [])
  return ref
}
function Panel({ what, chat, lang, close }: { what: Match | 'call'; chat: ChatState; lang: Lang; close: () => void }) {
  const t = words[lang], and = lang === 'ar' ? '، ' : ', '
  const ref = useDialog(close)
  const home = what === 'call' ? null : what
  const [slots, setSlots] = useState<Slot[] | null>(null)
  const [slot, setSlot] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => home && api<Slot[]>(`/homes/${home.id}/slots?lang=${lang}`).then(setSlots).catch(() => setSlots([]))
  useEffect(() => { load() }, [])
  const viewing = !!home && slots?.length !== 0
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    if (viewing && !slot) return setError(t.errors.time)
    setBusy(true); setError('')
    const person = { name: f.get('name'), phone: f.get('phone'), lang, agreed: true }
    try {
      if (viewing) { const r = await api<{ starts: string; agent: string }>(`/chats/${chat.id}/viewings`, { ...person, home: home!.id, starts: slot, agent: slots!.find((s) => s.starts === slot)!.agent }); setDone(t.booked(when(r.starts, lang), r.agent)) }
      else { const r = await api<{ agent: string | null }>(`/chats/${chat.id}/callbacks`, person); setDone(t.called(r.agent)) }
    } catch (x) { const m = (x as Error).message; setError(t.errors[m] ?? t.errors.other); if (m === 'taken') { setSlot(''); load() } } finally { setBusy(false) }
  }
  const days = Map.groupBy(slots ?? [], (s) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' }).format(new Date(s.starts)))
  return (
    <dialog ref={ref} aria-labelledby="panel-title" onClick={(e) => e.target === ref.current && ref.current!.close()}>
      <div className="panel">
        <button className="plain shut" onClick={() => ref.current!.close()}>{t.close}</button>
        {home ? <><h2 id="panel-title">{types[lang][home.type]}{and}{areas[lang][home.area]}</h2><p className="price">{amount(home, lang)}</p>
          <p className="facts">{roomsCount(home.bedrooms, lang)}{and}{t.baths(home.bathrooms)}{and}<bdi>{home.size} m²</bdi>{and}{t.floor(home.floor)}{and}{home.ready ? t.ready : t.later}{home.installments ? and + t.inst : ''}{and}{home.ref}</p>
          <ul className="reasons">{home.reasons.map((r, i) => r.kind === 'feature' ? <li key={i}><Tick ok={r.ok} /><span>{features[lang][r.feature]}: {r.ok ? r.text : t.notSaid}</span></li> : r.kind === 'meaning' ? <li key={i}><span dir="auto">“{r.wish}”. {t.nearest}: {r.text}</span></li> : r.kind === 'not_mentioned' ? <li key={i}><Tick ok={false} /><span dir="auto">“{r.wish}”: {t.notSaid}</span></li> : null)}</ul>
          <ul className="about">{home.about[lang].map((l) => <li key={l}>{l}</li>)}</ul></>
          : <><h2 id="panel-title">{t.callTitle}</h2><p>{t.callText}</p></>}
        {done ? <p className="done" role="status">{done}</p> : <form onSubmit={submit}>
          {home && <h3>{t.book}</h3>}
          {home && slots?.length === 0 && <p>{t.noTimes}</p>}
          {home && slots && slots.length > 0 && <fieldset className="times"><legend>{t.pickTime}</legend>{[...days].slice(0, 5).map(([d, l]) => <div key={d}><span>{d}</span>{l.map((s) => <label key={s.starts}><input type="radio" name="slot" checked={slot === s.starts} onChange={() => setSlot(s.starts)} /><span>{new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { hour: 'numeric', hour12: true, timeZone: 'Africa/Cairo' }).format(new Date(s.starts))}</span></label>)}</div>)}</fieldset>}
          <div className="two"><label>{t.yourName}<input name="name" required minLength={2} maxLength={80} autoComplete="name" /></label><label>{t.phone}<input name="phone" required type="tel" dir="ltr" autoComplete="tel" aria-describedby="problem" /></label></div>
          <label className="agree"><input type="checkbox" required /><span>{t.agree}</span></label>
          <p id="problem" className="error" role="alert">{error}</p>
          <button className="main" disabled={busy}>{viewing ? t.confirm : t.sendCall}</button>
        </form>}
      </div>
    </dialog>
  )
}

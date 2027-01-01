// One message in, one answer out. Everything Wusla says is a fixed text with facts from the database.
import { homesCount, label, price, questions } from '../shared/labels.ts'
import type { Brief, ChatState, Field, Lang, Mark, Question, Turn } from '../shared/types.ts'
import { certain, merge } from './certain.ts'
import { type Db, log, pool, tx } from './db.ts'
import { addWishes, own, read, type Reading, ReaderDown } from './reader.ts'
import { search } from './search.ts'
import { find } from './text.ts'

export class NotFound extends Error {}
const SAY = {
  ar: {
    hello: 'اكتب المنطقة أو الميزانية أو أي حاجة مهمة في البيت، وهدوّر على اللي يناسبها.', found: (n: number) => `لقيت ${homesCount(n, 'ar')} فيهم كل الشروط.`, one: 'لقيت بيت واحد فيه كل الشروط.', none: 'مفيش بيت فيه كل الشروط دي دلوقتي.',
    half: 'ممكن تكون فيه حاجة في رسالتك ماتفهمتش. راجع القايمة، والرسالة كلها هتوصل لفريقنا لو حجزت أو طلبت مكالمة.', person: 'ده محتاج رد من حد من فريقنا. ممكن تسيب رقمك ونكلمك.', text: 'بقدر أقرا الرسايل المكتوبة بس.',
  },
  en: {
    hello: 'Write an area, a budget or anything that matters in your home, and I’ll look for it.', found: (n: number) => `I found ${homesCount(n, 'en')} that meet every condition.`, one: 'I found one home that meets every condition.', none: 'No home meets all of these conditions right now.',
    half: 'I may have missed something in your message. Please check the list. Our team sees the whole message if you book or ask for a call.', person: 'Someone from our team has to answer that. Leave your number and we’ll call you.', text: 'I can only read written messages.',
  },
}
export const sayings = SAY
export const langOf = (text: string): Lang => (/[\u0600-\u06ff]/.test(text) ? 'ar' : 'en')

/** From half a million up, nobody pays that as rent here. Below 200,000, nobody can buy. */
export const guessPurpose = (b: Brief): Brief => (b.purpose || !b.budget ? b : b.budget >= 500_000 ? { ...b, purpose: 'buy' } : b.budget <= 200_000 ? { ...b, purpose: 'rent' } : b)

export async function newChat(phone?: string): Promise<string> {
  if (!phone) return (await pool.query('insert into chats default values returning id')).rows[0].id
  return (await pool.query('insert into chats (phone) values ($1) on conflict (phone) do update set touched_at = now() returning id', [phone])).rows[0].id
}
async function load(db: Db, id: string, lock = false) {
  const r = (await db.query(`select brief, asked from chats where id = $1${lock ? ' for update' : ''}`, [id])).rows[0]
  if (!r) throw new NotFound()
  return r as { brief: Brief; asked: string[] }
}

/** Saves what changed, searches again and answers. */
async function reply(db: Db, id: string, brief: Brief, asked: string[], lang: Lang, opts: { half?: boolean; person?: boolean; nothing?: boolean } = {}) {
  const s = SAY[lang]
  const found = await search(brief, lang, asked, db)
  const question = opts.person ? null : found.question
  const say = [opts.person && s.person, opts.half && s.half, opts.nothing ? !opts.person && !opts.half && s.hello : found.total === 0 ? s.none : found.total === 1 ? s.one : s.found(found.total)].filter(Boolean).join(' ')
  if (question) asked = [...new Set([...asked, question.field])]
  await db.query('update chats set brief = $2, asked = $3, touched_at = now() where id = $1', [id, brief, asked])
  await db.query('insert into turns (chat_id, sender, say, question) values ($1, $2, $3, $4)', [id, 'wusla', say, question && JSON.stringify(question)])
  return { ...found, say, question, nothing: !!opts.nothing }
}

/** `also` runs in the same transaction, so a reply and its delivery are saved together. */
export async function message(id: string, text: string, lang: Lang, also?: (db: Db, r: Awaited<ReturnType<typeof reply>>) => Promise<unknown>) {
  await load(pool, id)
  const facts = certain(text)
  let reading: Reading = own(text)
  let half = false
  const t = Date.now()
  try { reading = await read(text) } catch (e) { if (!(e instanceof ReaderDown)) throw e; half = true; log('reader failed', { error: e.message }) }
  log('read', { ms: Date.now() - t, wishes: reading.wishes.length, refused: reading.refused })
  const marks: Mark[] = [...facts.marks]
  for (const w of reading.wishes) { const at = find(w.quote, text); if (at && !marks.some((m) => m.from < at[1] && m.to > at[0])) marks.push({ from: at[0], to: at[1], field: 'wishes' }) }
  const nothing = !facts.marks.length && !reading.wishes.length
  await tx(async (db) => {
    const chat = await load(db, id, true)
    let brief = merge(chat.brief, facts)
    if (facts.set.budget) brief = guessPurpose(brief)
    if (reading.wishes.length) brief.wishes = addWishes(brief.wishes, reading.wishes)
    await db.query('insert into turns (chat_id, sender, body, marks, reading) values ($1, $2, $3, $4, $5)', [id, 'buyer', text, JSON.stringify(marks.sort((a, b) => a.from - b.from)), { ...reading, half }])
    const r = await reply(db, id, brief, chat.asked, lang, { half, person: reading.intent === 'person', nothing })
    await also?.(db, r)
  })
}

/** A button under a question, or "change this" when little was found. */
export async function answer(id: string, field: Field, value: string, lang: Lang) {
  await tx(async (db) => {
    const { brief, asked } = await load(db, id, true)
    const next: Brief = { ...brief }
    if (value !== 'any') Object.assign(next, { [field]: field === 'areas' || field === 'types' ? [value] : field === 'budget' || field === 'bedrooms' ? Number(value) : field === 'purpose' ? value : true })
    await db.query('insert into turns (chat_id, sender, body) values ($1, $2, $3)', [id, 'buyer', label(field, value, lang)])
    await reply(db, id, next, [...asked, field], lang)
  })
}
export async function remove(id: string, field: string, value: string | undefined, lang: Lang) {
  await tx(async (db) => {
    const { brief, asked } = await load(db, id, true)
    const next: any = { ...brief }
    if (field === 'musts') next.wishes = (brief.wishes ?? []).map((w) => ({ ...w, must: false }))
    else if (value !== undefined && Array.isArray(next[field])) next[field] = next[field].filter((x: any) => (typeof x === 'string' ? x : x.quote) !== value)
    else delete next[field]
    if (field === 'budget') delete next.stretch
    if (Array.isArray(next[field]) && !next[field].length) delete next[field]
    await reply(db, id, next, [...new Set([...asked, field])], lang)
  })
}

export async function state(id: string, lang: Lang): Promise<ChatState> {
  const { brief, asked } = await load(pool, id)
  const turns = (await pool.query('select id, sender, body, marks, say, question from turns where chat_id = $1 order by id desc limit 60', [id])).rows.reverse().map((t): Turn => ({ id: t.id, from: t.sender, text: t.body ?? undefined, marks: t.marks ?? undefined, say: t.say ?? undefined, question: t.question as Question | null }))
  const { total, matches, relax, meaning } = await search(brief, lang, asked)
  return { id, brief, turns, total, matches: Object.keys(brief).length ? matches : [], relax, meaning }
}

/** The brief in words, for the agent and for WhatsApp. */
export function describe(b: Brief, lang: Lang): string[] {
  const out: string[] = []
  for (const f of ['purpose', 'types', 'areas', 'not_areas', 'bedrooms', 'size', 'budget_min', 'budget', 'stretch', 'floor', 'ready', 'installments'] as Field[]) { const v = b[f] as any; if (v !== undefined) for (const x of Array.isArray(v) ? v : [v]) out.push(label(f, x, lang)) }
  return [...out, ...(b.wishes ?? []).map((w) => `“${w.quote}”${w.must ? (lang === 'ar' ? ' (ضروري)' : ' (must)') : ''}`)]
}
export { price, questions }

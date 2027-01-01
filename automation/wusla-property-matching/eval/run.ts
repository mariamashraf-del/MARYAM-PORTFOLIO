// How well does a model find wishes? Every message is invented and was written before any model was tried.
// Without AI_URL, only the word lists are measured. SET=hard and SET=fresh take messages that avoid the words in those lists.
// AI_URL=http://localhost:11434/v1 AI_MODEL=gemma3:4b node eval/run.ts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { certain } from '../server/certain.ts'
import { check, join, own, type Reading, ReaderDown, request } from '../server/reader.ts'

const file = (m: string) => `${m.replace(/[^\w.-]+/g, '-')}${process.env.SET ? `-${process.env.SET}` : ''}.json`
type Case = { text: string; facts: object; wishes: string[]; not?: string[]; must?: string[]; free?: number; intent?: string }
const cases: Case[] = JSON.parse(readFileSync(new URL(process.env.SET ? `messages-${process.env.SET}.json` : 'messages.json', import.meta.url), 'utf8'))
/** RECHECK=1 uses the saved answers of a model again, after a change to our own checks. */
const saved: { text: string; answer: string; seconds: number }[] = process.env.RECHECK ? JSON.parse(readFileSync(new URL(`results/${file(process.env.AI_MODEL!)}`, import.meta.url), 'utf8')).answers : []
const model = process.env.AI_MODEL || 'word-lists'
const raw = async (text: string) => {
  const r = await fetch(`${process.env.AI_URL}/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.AI_KEY || 'none'}` }, body: JSON.stringify(request(text, model)), signal: AbortSignal.timeout(180_000) })
  return ((await r.json()) as any).choices?.[0]?.message?.content ?? ''
}
const even = (o: object) => JSON.stringify(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? [...v].sort() : v]).sort())
const same = (a: object, b: object) => even(a) === even(b)
const t = { messages: cases.length, facts_right: 0, wishes: 0, found: 0, wrong: 0, unwanted_taken: 0, unwanted_without_our_checks: 0, must_right: 0, must: 0, must_invented: 0, person_right: 0, person: 0, unreadable: 0 }
let alone = 0
const rows: object[] = [], times: number[] = []
for (const c of cases) {
  if (same(certain(c.text).set, c.facts)) t.facts_right++
  else console.log('facts:', c.text, certain(c.text).set)
  const start = performance.now()
  const old = saved.find((s) => s.text === c.text)
  const content = old ? old.answer : process.env.AI_URL ? await raw(c.text) : ''
  times.push(old ? old.seconds : (performance.now() - start) / 1000)
  let r: Reading = own(c.text)
  if (content) try { const m = check(content, c.text); alone += c.wishes.filter((w) => m.wishes.some((x) => x.feature === w)).length; r = join(r, m, c.text) } catch (e) { if (!(e instanceof ReaderDown)) throw e; t.unreadable++ }
  const got = r.wishes.flatMap((w) => w.feature ?? [])
  const said = (() => { try { return (JSON.parse(content).wishes ?? []).map((w: any) => w.feature) } catch { return [] } })()
  t.wishes += c.wishes.length; t.found += c.wishes.filter((w) => got.includes(w as never)).length
  const wrong = got.filter((g) => !c.wishes.includes(g)); t.wrong += wrong.length
  t.unwanted_taken += got.filter((g) => c.not?.includes(g)).length; t.unwanted_without_our_checks += said.filter((g: string) => c.not?.includes(g)).length
  const musts = r.wishes.filter((w) => w.must).map((w) => w.feature as string)
  t.must += c.must?.length ?? 0; t.must_right += (c.must ?? []).filter((m) => musts.includes(m)).length; t.must_invented += musts.filter((m) => !c.must?.includes(m)).length
  if (c.intent) { t.person++; if (r.intent === c.intent) t.person_right++ }
  const invented = musts.filter((m) => !c.must?.includes(m))
  if (invented.length) console.log('must:', invented, '|', c.text)
  const missed = c.wishes.filter((w) => !got.includes(w as never))
  if (missed.length || wrong.length) console.log(missed.length ? `missed ${missed}` : '', wrong.length ? `wrong ${wrong}` : '', '|', c.text)
  rows.push({ text: c.text, expected: c.wishes, ...r, answer: content, seconds: Number(times.at(-1)!.toFixed(2)) })
}
const result = { model, ...t, found_by_model_alone: alone, median_seconds: Number(times.sort((a, b) => a - b)[times.length >> 1].toFixed(1)) }
console.log(JSON.stringify(result, null, 2))
try { mkdirSync(new URL('results/', import.meta.url), { recursive: true }); writeFileSync(new URL(`results/${file(model)}`, import.meta.url), `${JSON.stringify({ ...result, answers: rows }, null, 1)}\n`) } catch { console.log('The details were not saved, because this folder can’t be written to.') }

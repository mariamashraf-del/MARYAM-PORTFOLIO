// Measures how well the connected reader understands customers.
//   npm run eval                                       the sandbox's word lists
//   AI_URL=… AI_MODEL=… AI_KEY=… npm run eval          a real model
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { buildRequest, readAnswer } from '../logic/reader.js'
import { words } from '../logic/text.js'

const url = process.env.AI_URL ?? 'http://localhost:8091/ai'
const model = process.env.AI_MODEL ?? 'offline-rules'
const atOnce = Number(process.env.AT_ONCE ?? 4)
interface Case { text: string; intent: string; address?: Record<string, string>; day?: string | null }
const file = process.env.MESSAGES ?? 'messages' // or second-look
const { today, cases } = JSON.parse(readFileSync(new URL(`./${file}.json`, import.meta.url), 'utf8')) as { today: string; cases: Case[] }

async function ask(c: Case) {
  const began = Date.now()
  let error = ''
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(`${url}/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.AI_KEY ?? 'none'}` }, body: JSON.stringify(buildRequest({ task: 'reply', text: c.text, asked: 'Shall we send the order?', today, model })), signal: AbortSignal.timeout(120_000) })
      if (r.ok) { const j = (await r.json()) as { choices: { message: { content: string } }[] }; return { ...readAnswer(j.choices[0].message.content, c.text, today), ms: Date.now() - began } }
      error = `status ${r.status}`
      if (r.status !== 429 && r.status < 500) break
    } catch (e) { error = (e as Error).message }
    await new Promise((done) => setTimeout(done, 2000 * (attempt + 1)))
  }
  throw new Error(`The AI service did not answer: ${error}`)
}

const rows: { c: Case; got: Awaited<ReturnType<typeof ask>> }[] = new Array(cases.length)
let next = 0
await Promise.all(Array.from({ length: atOnce }, async () => { while (next < cases.length) { const i = next++; rows[i] = { c: cases[i], got: await ask(cases[i]) } } }))

const LIMIT = 0.6
const share = (n: number, of: number) => ({ right: n, of, percent: of ? Math.round((n / of) * 100) : null })
const acted = (r: (typeof rows)[number]) => r.got.ok && r.got.value!.confidence >= (r.got.value!.intent === 'cancel' ? 0.8 : LIMIT) && r.got.value!.intent !== 'unclear'
const wrong = rows.filter((r) => !r.got.ok || r.got.value!.intent !== r.c.intent)
// The mistakes that matter: a parcel sent, or an order cancelled, that the customer did not ask for.
const harmful = wrong.filter((r) => acted(r) && ['confirm', 'cancel'].includes(r.got.value!.intent))
const parts = rows.flatMap((r) => Object.entries(r.c.address ?? {}).map(([k, v]) => { const got = new Set(words((r.got.value?.address as Record<string, string> | undefined)?.[k] ?? '')); return words(v).every((w) => got.has(w)) }))
const days = rows.filter((r) => r.c.day !== undefined)
const times = rows.map((r) => r.got.ms).sort((a, b) => a - b)
const result = {
  model, messages: rows.length,
  intent: share(rows.length - wrong.length, rows.length),
  address_parts: share(parts.filter(Boolean).length, parts.length),
  days: share(days.filter((r) => r.got.ok && r.got.value!.intent === 'postpone' && r.got.value!.postpone_to === r.c.day).length, days.length),
  unusable_answers: rows.filter((r) => !r.got.ok).length,
  wrongly_confirmed_or_cancelled: harmful.length,
  median_ms: times[Math.floor(times.length / 2)],
  mistakes: wrong.map((r) => ({ text: r.c.text, expected: r.c.intent, got: r.got.ok ? r.got.value!.intent : r.got.error, confidence: r.got.value?.confidence, acted_on: acted(r) })),
}
mkdirSync(new URL('./results/', import.meta.url), { recursive: true })
writeFileSync(new URL(`./results/${model.replace(/[^\w.-]+/g, '-')}${file === 'messages' ? '' : `.${file}`}.json`, import.meta.url), `${JSON.stringify(result, null, 2)}\n`)
console.log({ ...result, mistakes: `${result.mistakes.length}, listed in eval/results` })

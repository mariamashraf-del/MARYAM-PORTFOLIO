// The part of a message that needs no interpretation: money, rooms, size, places. A model never sees or changes these numbers.
import type { Area, Brief, Field, HomeType, Mark } from '../shared/types.ts'
import { fold } from './text.ts'

const AREA_NAMES: Record<Area, string> = {
  new_cairo: 'التجمع(?: (?:الخامس|الاول|التالت))?|القاهره الجديده|new cairo|tagamoa|tagamo3|fifth settlement|5th settlement', madinaty: 'مدينتي|madinaty', zayed: '(?:الشيخ )?زايد|(?:sheikh )?zayed',
  october: '(?:6 |سته |السادس من )?اكتوبر|(?:6th of )?october', maadi: 'المعادي|معادي|maadi', heliopolis: 'مصر الجديده|heliopolis|masr el gedida', nasr_city: 'مدينه نصر|nasr city|madinet nasr', mohandessin: 'المهندسين|مهندسين|mohandes+in|mohandeseen',
}
const TYPE_NAMES: Record<HomeType, string> = { apartment: 'شقه|شقق|شقتين|apartments?|flats?|sha2a', duplex: 'دوبلكس|duplex(?:es)?', studio: 'ستوديو|استوديو|studios?', townhouse: 'تاون ?هاوس|town ?houses?', villa: 'فيلا|فلل|فيلات|villas?' }
const WORDS: Record<string, number> = {
  واحد: 1, واحده: 1, اتنين: 2, اثنين: 2, تلات: 3, تلاته: 3, ثلاث: 3, ثلاثه: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5, ست: 6, سته: 6, سبع: 7, سبعه: 7, تمن: 8, تمانيه: 8, ثمانيه: 8, تسع: 9, تسعه: 9, عشره: 10,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
}
const NUM = `(?:\\d+(?:[.,]\\d+)*|${Object.keys(WORDS).join('|')})`
const PART = '(?: ?و ?(نص|ربع))?'
const UNIT = 'مليونين|مليون|ملايين|الفين|الف|الاف|millions?|mil|m|thousand|k'
// A word may carry "and" in front: "ومش" is "and not".
const [A, Z] = ['(?<![\\p{L}\\p{N}])(?:و(?=\\p{L}{2}))?', '(?![\\p{L}\\p{N}])']
const PRE = '(?:[وبف]?(?:ال)?|ل(?:ل)?|in )'

const number = (s: string) => WORDS[s] ?? Number(s.replace(/[.,](?=\d{3}(?:\D|$))/g, '').replace(',', '.'))
const part = (s?: string) => (s === 'نص' ? 0.5 : s === 'ربع' ? 0.25 : 0)
const factor = (u: string) => (/^(مليون|ملايين|mil|m)/.test(u) ? 1e6 : 1e3)

export type Found = { set: Partial<Brief>; marks: Mark[]; adds: boolean }

export function certain(text: string): Found {
  const { s: whole, at } = fold(text)
  let s = whole
  const set: Partial<Brief> = {}
  const marks: Mark[] = []
  /** Marks a hit and blanks it, so that "3 مليون" isn't read again as three of something else. */
  const use = (m: RegExpExecArray, field: Field) => {
    marks.push({ from: at[m.index], to: at[m.index + m[0].trimEnd().length - 1] + 1, field })
    s = s.slice(0, m.index) + '\u0001'.repeat(m[0].length) + s.slice(m.index + m[0].length)
  }
  const look = (re: string) => new RegExp(re, 'u').exec(s)
  const each = (re: string, fn: (m: RegExpExecArray) => void) => { for (let m = look(re), i = 0; m && i < 9; m = look(re), i++) fn(m) }

  // ---- money ----
  const money = `(?: ?(?:جنيه|ج|egp|le|pounds?))?${Z}`
  const range = look(`${A}(?:من|بين|from|between)? ?(${NUM})${PART} ?(${UNIT})? ?(?:-|–|ل|الي|لحد|و|to|and) ?(${NUM})${PART} ?(${UNIT})${PART}${money}`)
  if (range) {
    const unit = factor(range[6])
    const low = (number(range[1]) + part(range[2])) * (range[3] ? factor(range[3]) : unit)
    const high = (number(range[4]) + part(range[5]) + part(range[7])) * unit
    if (low < high) { set.budget_min = Math.round(low); set.budget = Math.round(high); use(range, 'budget') }
  }
  if (!set.budget) {
    each(`${A}(?:(${NUM})${PART} ?)?(${UNIT})${PART}${money}`, (m) => {
      const double = /^(مليونين|الفين)$/.test(m[3])
      if (!m[1] && /^[a-z]/.test(m[3])) return void (s = s.slice(0, m.index) + '\u0001' + s.slice(m.index + 1)) // a lone "m"
      const value = Math.round(((m[1] ? number(m[1]) : double ? 2 : 1) + part(m[2]) + part(m[4])) * factor(m[3]))
      const before = s.slice(Math.max(0, m.index - 18), m.index)
      const least = /(فوق|اكتر من|علي الاقل|اقل حاجه|at least|above|over|from) ?$/.test(before)
      if (least) set.budget_min = value
      else set.budget = value
      use(m, 'budget')
    })
    const bare = set.budget === undefined && (look(`${A}(?:ميزاني\\p{L}*|لحد|حدود|اقصي|budget(?: is)?|up to|max|under) ?(?:هي |of )?(\\d[\\d.,]{3,})${money}`) ?? look(`${A}(\\d[\\d.,]{3,}) ?(?:جنيه|egp|le|pounds?)${Z}`))
    if (bare && number(bare[1]) >= 1000) { set.budget = number(bare[1]); use(bare, 'budget') }
  }
  const stretch = look(`${A}(?:(?:ممكن|نقدر|اقدر) (?:ا|ن)?زود(?:ها)?(?: (?:شويه|حاجه بسيطه|سنه))?|(?:ا|ن)زود(?:ها)? (?:شويه|سنه)|في حدود المرونه|(?:can|could) (?:stretch|go (?:a bit )?higher)|flexible)${Z}`)
  if (stretch) { set.stretch = true; use(stretch, 'stretch') }

  // ---- size and rooms ----
  const size = look(`${A}(${NUM}) ?(?:متر(?: مربع)?|م2|م²|م|sqm|m2|m²|sq ?m|square met(?:er|re)s?)(?! (?:من|عن|from))${Z}`)
  if (size && number(size[1]) >= 30 && number(size[1]) <= 2000) { set.size = Math.round(number(size[1])); use(size, 'size') }
  const rooms = look(`${A}(?:(${NUM})[ -]?(?:اوض(?:ه)?|غرف(?:ه)?|نوم|bed ?rooms?|beds?|br|rooms?|owad|ghoraf)(?: نوم)?|(اوضتين|غرفتين)(?: نوم)?|(?:اوضه|غرفه)(?: نوم)? (واحده|وحده))${Z}`)
  if (rooms) { const n = rooms[2] ? 2 : rooms[3] ? 1 : number(rooms[1]); if (n >= 1 && n <= 9) { set.bedrooms = Math.round(n); use(rooms, 'bedrooms') } }

  // ---- places and types ----
  for (const [area, names] of Object.entries(AREA_NAMES) as [Area, string][]) each(`${A}(?:(مش|غير|بلاش|ماعدا|not|except) (?:في |in )?)?${PRE}(?:${names})${Z}`, (m) => {
    const key = m[1] ? 'not_areas' : 'areas'
    if (!set[key]?.includes(area)) set[key] = [...(set[key] ?? []), area]
    use(m, key)
  })
  for (const [type, names] of Object.entries(TYPE_NAMES) as [HomeType, string][]) each(`${A}${PRE}(?:${names})${Z}`, (m) => { if (!set.types?.includes(type)) set.types = [...(set.types ?? []), type]; use(m, 'types') })

  // ---- the rest ----
  const upper = look(`${A}(?:مش|غير|بلاش|not|no)(?: (?:في|on|a|the|عايز\\p{L}*|عاوز\\p{L}*))*(?: دور| الدور)? ?(?:ال)?(?:ارضي|ground(?:[ -]floor)?)${Z}`)
  if (upper) { set.floor = 'not_ground'; use(upper, 'floor') } else { const g = look(`${A}(?:دور |الدور )?(?:ال)?(?:ارضي|ground[ -]floor)${Z}`); if (g && !/(مش|غير|بلاش|ماعدا|not?|except|without)(?: \S+){0,2} ?$/.test(s.slice(0, g.index))) { set.floor = 'ground'; use(g, 'floor') } }
  const rent = look(`${A}(?:لل|ب|ال|ل)?(?:ايجار|اجار|اءجر|اجر|ااجر|ءاجر|استاجر|rent(?:al|ing)?|lease)${Z}`)
  // "Buy milk" is no search for a home.
  const HOME = '(?= *(?:$|[,.;!?؟\\n\u0001]|في |او |ولا |a |an |in |or |not |شق|بيت|مكان|وحد|عقار|flat|apart|home|house|villa|property|place))'
  const buy = look(`${A}(?:لل|ب|ال|ل)?(?:شراء|شرا|تمليك|to own)${Z}`) ?? look(`${A}(?:اشتري|نشتري|buy(?:ing)?|purchase)${Z}${HOME}`)
  if (rent && !buy) { set.purpose = 'rent'; use(rent, 'purpose') } else if (buy && !rent) { set.purpose = 'buy'; use(buy, 'purpose') }
  const ready = look(`${A}(?:استلام فوري|تسليم فوري|جاهزه? (?:للسكن|علي السكن)|ready to move(?: in)?|move[ -]in ready)${Z}`)
  if (ready) { set.ready = true; use(ready, 'ready') }
  const inst = look(`${A}(?:ب|ال|بال|علي )?(?:تقسيط|قسط|اقساط|installments?|instalments?)${Z}`)
  if (inst) { set.installments = true; use(inst, 'installments') }

  return { set, marks: marks.sort((a, b) => a.from - b.from), adds: /(كمان|برضه|برضو|ايضا|also|as well|too)/.test(whole) }
}

/** New facts replace old ones. Areas and types are added when the buyer says "also". */
export function merge(brief: Brief, { set, adds }: Found): Brief {
  const next: Brief = { ...brief, ...set }
  if (adds) for (const k of ['areas', 'types'] as const) if (set[k] && brief[k]) Object.assign(next, { [k]: [...new Set([...brief[k], ...set[k]])] })
  if (set.budget && !set.budget_min) delete next.budget_min
  if (set.areas && next.not_areas) next.not_areas = next.not_areas.filter((a) => !set.areas!.includes(a))
  if (set.not_areas && next.areas) next.areas = next.areas.filter((a) => !set.not_areas!.includes(a))
  for (const k of ['areas', 'not_areas', 'types'] as const) if (!next[k]?.length) delete next[k]
  return next
}

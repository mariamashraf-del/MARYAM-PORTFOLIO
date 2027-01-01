// Wishes that are said with a plain word, like "school" or "lift". No model is needed for those, and it can't miss them.
import { fold } from './text.ts'
import type { Feature } from '../shared/types.ts'

const LISTS: [Feature | null, string][] = [
  ['school', 'مدرس[هة]|مدارس|حضان[هة]|school|nursery|madrasa|madares'], ['quiet', 'هادي\\p{L}*|هدوء|دوش[هة]|زحم[هة]|quiet|calm|noise|hady|hadya'], ['sunny', 'شمس|تهوي[هة]|بحري|منور\\p{L}*|هوا|sunny|sun|sunlight|bright|airy|shams'],
  ['green_view', 'خضر[هة]|شجر|فيو اخضر|تطل علي جنين[هة]|green|trees|garden view'], ['metro', 'مترو|مواصلات|metro|public transport'], ['renovated', 'متشطب\\p{L}*|متجدد\\p{L}*|تشطيب|renovated|finished|metshatab\\p{L}*'],
  ['parking', 'جراج|ركن[هة]?|اركن|parking|garage'], ['security', 'امان|امن|حراس[هة]|security|safe|secure|guards?'], ['pool', 'حمام سباح[هة]|بيسين|pool|swimming'], ['shops', 'سوبر ماركت|محلات|خدمات|صيدلي[هة]|shops|supermarket|services'],
  ['lift', 'اسانسير|مصعد|lift|elevator|asanser'], ['garden', 'جنين[هة]|حديق[هة]|garden|geneina'], ['roof', 'رووف|سطح|roof'], ['pets', 'كلب|كلاب|قط[هة]?|قطط|حيوانات|dogs?|cats?|pets?'], ['step_free', 'سلالم|سلم|كرسي متحرك|رامب|stairs|wheelchair|steps'],
  [null, 'سقف عالي|مطبخ (?:مفتوح|مقفول)|اوض[هة] مكتب|مكتب|غسيل|ارضيات خشب|high ceilings?|study|laundry|wooden floors?|(?:open|separate) kitchen'],
]
const PERSON = /(ينفع اكلم|اكلم حد|كلموني|رقم|موظف|مندوب|العمول[هة]|العقد|قابل للتفاوض|الخصم|speak to|call me|talk to|agent|commission|contract|negotiable)/u

export function obvious(text: string) {
  const { s, at } = fold(text)
  const wishes: { quote: string; feature: Feature | null; must: boolean }[] = []
  const used: [number, number][] = []
  // A known wish is taken with the words before it, up to the last comma or "and". A free one is taken alone, because extra words blur the comparison.
  for (const [feature, list] of LISTS) {
    const m = new RegExp(`(?<![\\p{L}\\p{N}])(?:[وبفل]?(?:ال)?)(?:${list})(?![\\p{L}\\p{N}])`, 'u').exec(s)
    if (!m || used.some(([a, b]) => m.index < b && m.index + m[0].length > a)) continue
    let from = m.index, to = m.index + m[0].length
    // "وأسانسير": the "and" starts something new.
    if (s[from] === 'و') from++
    else if (feature) {
      const before = /(?:^|[,.!?؟;\n]| و(?=\p{L}{3,} )| and )([^,.!?؟;\n]*)$/u.exec(s.slice(0, from))
      if (before && before[1].trim().split(/\s+/).length <= 3) from -= before[1].trimStart().length
    }
    while (s[from] === ' ') from++
    used.push([from, to])
    wishes.push({ quote: text.slice(at[from], at[to - 1] + 1), feature, must: true }) // check() decides whether they said "must"
  }
  return { intent: PERSON.test(s) ? ('person' as const) : wishes.length ? ('search' as const) : ('other' as const), wishes }
}

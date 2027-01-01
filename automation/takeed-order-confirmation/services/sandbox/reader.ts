// A stand-in for an AI model: word lists and patterns, no AI at all. It lets the demo run offline and free.
// It answers in the same format as a real model, and the office page shows its name, "offline-rules".
import { ADDRESS_PARTS } from '../../logic/reader.js'
import { plain } from '../../logic/text.js'
import { addDays } from '../../logic/rules.js'

const has = (t: string, ...list: string[]) => list.some((w) => ` ${t} `.includes(` ${w} `))
const areas: [string, string][] = [['المهندسين', 'الجيزة'], ['الدقي', 'الجيزة'], ['الشيخ زايد', 'الجيزة'], ['اكتوبر', 'الجيزة'], ['فيصل', 'الجيزة'], ['الهرم', 'الجيزة'], ['المعادي', 'القاهرة'], ['مدينة نصر', 'القاهرة'], ['مصر الجديدة', 'القاهرة'], ['التجمع الخامس', 'القاهرة'], ['الزمالك', 'القاهرة'], ['شبرا', 'القاهرة'], ['سموحة', 'الإسكندرية'], ['ميامي', 'الإسكندرية'], ['سيدي جابر', 'الإسكندرية']]
const days: [RegExp, number][] = [[/(الاحد|sunday)/, 0], [/(الاتنين|الاثنين|monday)/, 1], [/(التلات|الثلاثاء|tuesday)/, 2], [/(الاربع|الاربعاء|wednesday)/, 3], [/(الخميس|thursday|5amis|khamis)/, 4], [/(الجمعه|friday)/, 5], [/(السبت|saturday)/, 6]]

function address(text: string) {
  const out: Record<string, string> = {}
  const t = text.replace(/[\n,،.]+/g, ' ، ').replace(/\s+/g, ' ')
  const end = '(?= ،| عمارة| عماره| مبنى| برج| رقم| الدور| دور| شقة| شقه| جنب| أمام| امام| قدام| خلف| بجوار| ورا| في | building| floor| next| near|$)'
  const pick = (re: RegExp) => re.exec(t)?.[0].trim()
  const street = pick(new RegExp(`(?<=^| )(?:شارع|ش) .+?${end}`)) ?? /(?:^| )((?:[A-Za-z]+ ){1,3}(?:street|st|road))\b/i.exec(t)?.[1]
  const building = pick(/(?:عمارة|عماره|مبنى|برج|building|villa|فيلا)(?: رقم)? [٠-٩\d]+/i) ?? /(?:^| )([٠-٩\d]+)(?= (?:شارع|ش) )/.exec(t)?.[1]
  const floor = pick(/(?:الدور|دور|floor) (?:[٠-٩\d]+|ال\S+|\S+)/i)
  const landmark = pick(new RegExp(`(?:جنب|أمام|امام|قدام|خلف|بجوار|ورا|next to|near) .+?(?= ،|$)`))
  const area = areas.find(([a]) => plain(text).includes(plain(a)))
  if (street) out.street = street
  if (building) out.building = building
  if (floor) out.floor = floor
  if (landmark) out.landmark = landmark
  if (area) { out.area = area[0]; out.city = area[1] }
  return out
}

export function read(text: string, today: string, atCheckout: boolean) {
  const t = plain(text)
  const found = address(text)
  let [intent, confidence] = ['unclear', 0.3]
  let day: string | null = null
  const weekday = days.find(([re]) => re.test(t))
  if (has(t, 'بعد بكره', 'بعد بكرا')) day = addDays(today, 2)
  else if (has(t, 'بكره', 'بكرا', 'tomorrow', 'bokra')) day = addDays(today, 1)
  else if (weekday) day = addDays(today, (weekday[1] - new Date(`${today}T12:00:00Z`).getUTCDay() + 7) % 7 || 7)

  if (atCheckout) [intent, confidence] = ['change_address', 0.9]
  else if (has(t, 'متبعتوش', 'ماتبعتوش', 'متكلمونيش', 'unsubscribe', 'stop')) [intent, confidence] = ['stop', 0.9]
  else if (/(الغ|كنسل|cancel|مش عايز|مش عاوز|مش محتاج|don t want)/.test(t)) [intent, confidence] = ['cancel', 0.9]
  else if (found.street || (found.building && has(t, 'العنوان')) || (found.area && has(t, 'العنوان', 'عنوان', 'address')) || (found.building && t.split(' ').length <= 5) || found.landmark) [intent, confidence] = ['change_address', 0.85]
  else if (/(غير|بدل|مقاس|لون|size|colou?r|زود|قطعه كمان)/.test(t)) [intent, confidence] = ['change_order', 0.8]
  else if (/[?؟]/.test(text) || has(t, 'بكام', 'امتي', 'فين', 'هل', 'when', 'how')) [intent, confidence] = ['question', 0.8]
  else if (day || has(t, 'اجل', 'اجلوا', 'اجلوه', 'later', 'وقت تاني')) [intent, confidence] = ['postpone', 0.85]
  else if (has(t, 'تمام', 'ايوه', 'ايوا', 'اه', 'اكد', 'اكدوا', 'موافق', 'ماشي', 'ok', 'okay', 'yes', 'confirm', 'aywa', 'tamam', 'اوك', 'اوكي', 'ابعتوه', 'ابعته')) [intent, confidence] = ['confirm', 0.9]
  else if (has(t, 'العنوان', 'address')) [intent, confidence] = ['change_address', 0.7]
  return {
    intent, confidence, postpone_to: intent === 'postpone' ? day : null, language: /[\u0600-\u06ff]/.test(text) ? 'ar' : 'en',
    address: intent === 'change_address' ? Object.fromEntries(ADDRESS_PARTS.map((p) => [p, found[p] ?? null])) : null,
  }
}

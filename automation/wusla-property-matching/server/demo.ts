// Invented homes and agents for the demo. The same ones every time.
import type { Area, Feature, HomeType } from '../shared/types.ts'
import { type Db, enqueue } from './db.ts'

let seed = 20270102
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
const pick = <T>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]
const chance = (p: number) => rnd() < p

type Line = [string, string]
const SAYS: Record<Feature, Line[]> = {
  school: [['مدرسة دولية على بعد خمس دقايق مشي.', 'An international school is a five-minute walk away.'], ['حضانة أطفال ومدرسة ابتدائي في نفس الشارع.', 'A nursery and a primary school are on the same street.']],
  quiet: [['الشارع جانبي ومفيهوش حركة عربيات.', 'It stands on a side street without through traffic.'], ['الشبابيك بتفتح على حوش داخلي هادي.', 'The windows open onto a quiet courtyard.']],
  sunny: [['بحري، والشمس بتدخل الريسبشن طول الصبح.', 'It faces north, and the living room has sun all morning.'], ['شبابيك كبيرة من ناحيتين وتهوية ممتازة.', 'Large windows on two sides keep it bright and airy.']],
  green_view: [['البلكونة بتطل على جنينة كبيرة.', 'The balcony looks out over a large garden.'], ['كل الأوض بتطل على شجر.', 'Every room looks onto trees.']],
  metro: [['محطة المترو على بعد 400 متر.', 'The metro station is 400 metres away.'], ['المترو على بعد عشر دقايق مشي.', 'The metro is a ten-minute walk away.']],
  renovated: [['اتجددت بالكامل السنة اللي فاتت، سباكة وكهربا.', 'Fully renovated last year, including plumbing and wiring.'], ['تشطيب كامل وجاهز، مش محتاج شغل.', 'Fully finished, with no work needed.']],
  parking: [['مكان خاص في الجراج تحت العمارة.', 'One private space in the garage under the building.'], ['مكانين ركنة باسم البيت.', 'Two parking spaces belong to the home.']],
  security: [['أمن على البوابة وكاميرات 24 ساعة.', 'Guards at the gate and cameras around the clock.'], ['حارس مقيم وباب عمارة بكود.', 'A resident guard and a coded front door.']],
  pool: [['حمام سباحة ونادي للسكان بس.', 'A pool and club for residents only.'], ['حمام سباحة مشترك مفتوح طول السنة.', 'A shared pool that is open all year.']],
  shops: [['سوبر ماركت وصيدلية تحت البيت.', 'A supermarket and a pharmacy are downstairs.'], ['شارع المحلات والبنوك على بعد دقيقتين.', 'The street with shops and banks is two minutes away.']],
  lift: [['العمارة فيها أسانسيرين.', 'The building has two lifts.'], ['أسانسير جديد.', 'There is a new lift.']],
  garden: [['جنينة خاصة 60 متر بباب من الريسبشن.', 'A private 60 m² garden opens from the living room.'], ['جنينة خاصة فيها شجر ليمون.', 'A private garden with lemon trees.']],
  roof: [['رووف خاص ليه سلم من جوه.', 'A private roof terrace with its own stairs inside.'], ['رووف خاص نصه متغطي.', 'A private roof terrace, half of it covered.']],
  pets: [['اتحاد الملاك بيسمح بالحيوانات الأليفة.', 'The building allows pets.'], ['الحيوانات الأليفة مسموحة.', 'Pets are welcome.']],
  step_free: [['المدخل برامب ومفيش سلالم لحد الباب.', 'A ramp at the entrance, and no steps up to the door.'], ['ممكن توصل الباب بكرسي متحرك.', 'The front door can be reached in a wheelchair.']],
}
const MORE: Line[] = [
  ['المطبخ مفتوح على الريسبشن.', 'The kitchen opens into the living room.'], ['مطبخ مقفول بشباك وباب خدمة.', 'A separate kitchen with a window and a service door.'], ['فيه أوضة مكتب صغيرة جنب المدخل.', 'There is a small study beside the entrance.'],
  ['أوضة النوم الرئيسية بحمام ودريسنج.', 'The main bedroom has its own bathroom and dressing room.'], ['أرضيات خشب في الأوض ورخام في الريسبشن.', 'Wooden floors in the bedrooms, marble in the living room.'], ['السقف عالي، 3.4 متر.', 'High ceilings, 3.4 metres.'],
  ['تكييف في كل الأوض.', 'Air conditioning in every room.'], ['فيه أوضة غسيل ومخزن.', 'It has a laundry room and storage.'], ['عداد كهربا وغاز باسم المالك.', 'Electricity and gas meters are in the owner’s name.'],
  ['البلكونة مقفولة زجاج وتنفع أوضة معيشة.', 'The balcony is glazed and works as a sitting room.'], ['المبنى من التسعينات وواجهته اتجددت.', 'The building is from the 1990s and has a new facade.'], ['الجيران مقيمين من سنين.', 'The neighbours have lived there for years.'],
]
const PER_METRE: Record<Area, number> = { new_cairo: 45_000, madinaty: 42_000, zayed: 47_000, october: 27_000, maadi: 40_000, heliopolis: 41_000, nasr_city: 30_000, mohandessin: 37_000 }
const NEW: Area[] = ['new_cairo', 'madinaty', 'zayed', 'october']
const METRO: Area[] = ['maadi', 'heliopolis', 'nasr_city', 'mohandessin']
const AGENTS = [
  ['هالة منير', 'Hala Mounir', ['new_cairo', 'madinaty', 'nasr_city'], ['ar', 'en'], '5001', [5]], ['شادي رزق', 'Shady Rizk', ['new_cairo', 'madinaty', 'heliopolis'], ['ar'], '5002', [5]],
  ['نيفين طه', 'Nevine Taha', ['zayed', 'october', 'mohandessin'], ['ar', 'en'], '5003', [5]], ['باهر صدقي', 'Baher Sedky', ['zayed', 'october'], ['ar'], '5004', [0]],
  ['ياسر بدران', 'Yasser Badran', ['maadi', 'mohandessin', 'heliopolis'], ['ar', 'en'], '5005', [0]], ['ريم وجدي', 'Reem Wagdy', ['maadi', 'nasr_city', 'heliopolis'], ['ar', 'en'], '5006', [5]],
] as const

export async function fill(db: Db) {
  if ((await db.query('select 1 from homes limit 1')).rowCount) return
  for (const a of AGENTS) await db.query('insert into agents (name_ar, name_en, areas, languages, crm_owner_id, days_off) values ($1,$2,$3,$4,$5,$6)', [...a])
  let n = 1000
  for (const area of Object.keys(PER_METRE) as Area[]) for (let i = 0; i < 45; i++) {
    const isNew = NEW.includes(area)
    const rent = i % 3 === 0
    const type: HomeType = pick(isNew ? (['apartment', 'apartment', 'apartment', 'duplex', 'studio', 'townhouse', 'villa'] as const) : (['apartment', 'apartment', 'apartment', 'apartment', 'duplex', 'studio'] as const))
    const house = type === 'villa' || type === 'townhouse'
    const bedrooms = type === 'studio' ? 1 : house ? 3 + Math.floor(rnd() * 3) : type === 'duplex' ? 3 + Math.floor(rnd() * 2) : 2 + Math.floor(rnd() * 3)
    const size = Math.round((type === 'studio' ? 45 + rnd() * 25 : bedrooms * (house ? 62 : type === 'duplex' ? 55 : 42) + 20 + rnd() * 30) / 5) * 5
    const floor = house ? null : chance(0.2) ? 0 : 1 + Math.floor(rnd() * 8)
    const f = new Set<Feature>()
    if (floor !== null && floor > 2) { if (chance(0.85)) f.add('lift') }
    if (house || (floor === 0 && chance(0.6))) f.add('garden')
    if (type === 'duplex' && chance(0.5)) f.add('roof')
    if (METRO.includes(area) && chance(0.45)) f.add('metro')
    if (isNew && chance(0.45)) f.add('pool')
    if (isNew && chance(0.6)) f.add('security')
    if ((floor === 0 || f.has('lift')) && chance(0.35)) f.add('step_free')
    for (const [k, p] of [['school', 0.35], ['quiet', 0.35], ['sunny', 0.4], ['green_view', 0.25], ['renovated', 0.35], ['parking', isNew ? 0.55 : 0.25], ['shops', 0.35], ['pets', 0.2]] as [Feature, number][]) if (chance(p)) f.add(k)
    const value = size * PER_METRE[area] * (0.85 + rnd() * 0.35) * (f.has('renovated') ? 1.06 : 1) * (house ? 1.25 : 1)
    const price = rent ? Math.round(value / 230 / 500) * 500 : Math.round(value / 50_000) * 50_000
    const ready = rent || chance(isNew ? 0.6 : 0.95)
    const id = (await db.query('insert into homes (ref, purpose, area, type, price, bedrooms, bathrooms, size, floor, ready, installments, features) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id',
      [`W${++n}`, rent ? 'rent' : 'buy', area, type, price, bedrooms, Math.max(1, bedrooms - (chance(0.6) ? 1 : 0)), size, floor, ready, !rent && (!ready || (isNew && chance(0.4))), [...f]])).rows[0].id
    const lines = [...[...f].map((k) => [k, ...pick(SAYS[k])] as const), ...[...MORE].sort(() => rnd() - 0.5).slice(0, 3).map((l) => [null, ...l] as const)]
    for (const [i, l] of lines.entries()) await db.query('insert into sentences (home_id, n, feature, ar, en) values ($1,$2,$3,$4,$5)', [id, i, ...l])
  }
  await enqueue(db, 'embed', 'first')
}

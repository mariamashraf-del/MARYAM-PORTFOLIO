import type { Area, Feature, Field, HomeType, Lang } from './types.ts'

type L<K extends string> = Record<Lang, Record<K, string>>
export const areas: L<Area> = {
  ar: { new_cairo: 'التجمع', madinaty: 'مدينتي', zayed: 'الشيخ زايد', october: '6 أكتوبر', maadi: 'المعادي', heliopolis: 'مصر الجديدة', nasr_city: 'مدينة نصر', mohandessin: 'المهندسين' },
  en: { new_cairo: 'New Cairo', madinaty: 'Madinaty', zayed: 'Sheikh Zayed', october: '6th of October', maadi: 'Maadi', heliopolis: 'Heliopolis', nasr_city: 'Nasr City', mohandessin: 'Mohandessin' },
}
export const types: L<HomeType> = {
  ar: { apartment: 'شقة', duplex: 'دوبلكس', studio: 'ستوديو', townhouse: 'تاون هاوس', villa: 'فيلا' },
  en: { apartment: 'Apartment', duplex: 'Duplex', studio: 'Studio', townhouse: 'Townhouse', villa: 'Villa' },
}
export const features: L<Feature> = {
  ar: { school: 'مدرسة قريبة', quiet: 'هدوء', sunny: 'شمس وتهوية', green_view: 'تطل على خضرة', metro: 'مواصلات قريبة', renovated: 'متشطبة', parking: 'مكان للعربية', security: 'أمن', pool: 'حمام سباحة', shops: 'خدمات قريبة', lift: 'أسانسير', garden: 'جنينة خاصة', roof: 'رووف خاص', pets: 'حيوانات أليفة', step_free: 'من غير سلالم' },
  en: { school: 'School nearby', quiet: 'Quiet', sunny: 'Sunny', green_view: 'Green view', metro: 'Transport nearby', renovated: 'Move-in condition', parking: 'Parking', security: 'Security', pool: 'Pool', shops: 'Shops nearby', lift: 'Lift', garden: 'Own garden', roof: 'Own roof', pets: 'Pets allowed', step_free: 'Step-free' },
}
export const fields: L<Field> = {
  ar: { purpose: 'شراء أو إيجار', areas: 'المنطقة', not_areas: 'غير', types: 'النوع', bedrooms: 'الأوض', size: 'المساحة', budget_min: 'أقل سعر', budget: 'الميزانية', stretch: 'الميزانية فيها مرونة', floor: 'الدور', ready: 'استلام فوري', installments: 'تقسيط', wishes: 'تفاصيل' },
  en: { purpose: 'Buy or rent', areas: 'Area', not_areas: 'Not in', types: 'Type', bedrooms: 'Bedrooms', size: 'Size', budget_min: 'Lowest price', budget: 'Budget', stretch: 'Budget can stretch', floor: 'Floor', ready: 'Ready now', installments: 'Installments', wishes: 'Details' },
}
export const purposes: L<'buy' | 'rent'> = { ar: { buy: 'شراء', rent: 'إيجار' }, en: { buy: 'To buy', rent: 'To rent' } }

const num = (n: number, max = 2) => n.toLocaleString('en-US', { maximumFractionDigits: max })
/** 6,250,000 as "6.25 million", 18,500 as it is. */
export const price = (n: number, lang: Lang) => (n >= 1e6 ? `${num(n / 1e6)} ${lang === 'ar' ? 'مليون' : 'million'}` : num(n)) + (lang === 'ar' ? ' جنيه' : ' EGP')
/** Arabic counts one, two, a few and many differently. */
export const homesCount = (n: number, lang: Lang) => (lang === 'en' ? `${num(n)} ${n === 1 ? 'home' : 'homes'}` : n === 1 ? 'بيت واحد' : n === 2 ? 'بيتين' : n <= 10 ? `${n} بيوت` : `${num(n)} بيت`)
export const roomsCount = (n: number, lang: Lang) => (lang === 'en' ? `${n} ${n === 1 ? 'bedroom' : 'bedrooms'}` : n === 1 ? 'أوضة واحدة' : n === 2 ? 'أوضتين' : n <= 10 ? `${n} أوض` : `${n} أوضة`)
export const when = (iso: string | Date, lang: Lang) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Africa/Cairo' }).format(new Date(iso))

export const questions: Record<Lang, Partial<Record<Field, string>>> = {
  ar: { purpose: 'شراء ولا إيجار؟', areas: 'فيه منطقة مفضلة؟', types: 'إيه نوع البيت؟', bedrooms: 'كام أوضة نوم على الأقل؟', budget: 'الميزانية لحد كام؟' },
  en: { purpose: 'To buy or to rent?', areas: 'Is there an area you prefer?', types: 'What type of home?', bedrooms: 'How many bedrooms at least?', budget: 'What is the most you would pay?' },
}
/** How one value of a field reads: on a button, a chip or in a note. */
export function label(field: Field, value: string | number | true, lang: Lang): string {
  const ar = lang === 'ar'
  if (value === 'any') return ar ? 'مش فارقة' : 'No preference'
  switch (field) {
    case 'purpose': return purposes[lang][value as 'buy']
    case 'areas': return areas[lang][value as Area]
    case 'not_areas': return `${ar ? 'غير' : 'Not in'} ${areas[lang][value as Area]}`
    case 'types': return types[lang][value as HomeType]
    case 'bedrooms': return ar ? `${roomsCount(Number(value), lang)} أو أكتر` : `${value} or more bedrooms`
    case 'size': return ar ? `حوالي ${value} م² أو أكبر` : `About ${value} m² or more`
    case 'budget': return ar ? `لحد ${price(Number(value), lang)}` : `Up to ${price(Number(value), lang)}`
    case 'budget_min': return ar ? `من ${price(Number(value), lang)}` : `From ${price(Number(value), lang)}`
    case 'floor': return value === 'ground' ? (ar ? 'دور أرضي' : 'Ground floor') : ar ? 'مش دور أرضي' : 'Not the ground floor'
    default: return fields[lang][field]
  }
}

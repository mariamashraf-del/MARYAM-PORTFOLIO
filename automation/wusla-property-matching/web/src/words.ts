import type { Lang } from '../../shared/types.ts'

const ar = {
  name: 'نوّار للعقارات', other: 'English', title: 'البيت اللي في بالك، اكتبه زي ما بتقوله.', concept: 'مشروع تجريبي. الشركة والبيوت والأسعار كلها متخيَّلة.',
  box: 'رسالتك', send: 'إرسال', sending: 'بيدوّر…', hint: 'مثلًا: المنطقة، الميزانية، وإيه المهم في البيت', examples: 'أو جرّب رسالة جاهزة:',
  samples: ['عايزة شقة 3 أوض في المعادي أو مصر الجديدة لحد 7 مليون، ممكن نزود شوية. قريبة من مدرسة كويسة وفيها شمس، ومش دور أرضي', 'شقة إيجار في المعادي أوضتين لحد 35 ألف، هادية وجنب المترو', 'فيلا في زايد بجنينة، لازم حمام سباحة'],
  brief: 'اللي فهمناه', undo: 'شيل', must: 'ضروري', clear: 'ابدأ من جديد', results: 'الأقرب للي كتبته', shown: (n: number) => `أول ${n} بالترتيب`, home: 'البيت', close: 'قفل', details: 'التفاصيل', book: 'احجز معاينة', call: 'كلموني', any: 'مش فارقة', none: 'مفيش نتايج',
  yes: 'موجود', no: 'مش مذكور', nearest: 'أقرب حاجة في الوصف', notSaid: 'مش مذكور في الوصف. اسأل الموظف.', over: (p: string) => `أعلى من الميزانية بـ ${p}`, inBudget: 'في الميزانية', moreRooms: (n: number) => (n === 1 ? 'أوضة زيادة' : n === 2 ? 'أوضتين زيادة' : `${n} أوض زيادة`), month: 'في الشهر',
  relax: 'لو غيّرت حاجة واحدة:', relaxTo: { budget: (p: string) => `الميزانية لحد ${p}`, bedrooms: (r: string) => `${r} أو أكتر`, areas: 'أي منطقة', types: 'أي نوع', size: 'أي مساحة', floor: 'أي دور', ready: 'مش لازم استلام فوري', installments: 'من غير تقسيط', wishes: 'الضروري يبقى مفضّل بس' } as Record<string, any>,
  floor: (n: number | null) => (n === null ? 'مستقل' : n === 0 ? 'دور أرضي' : `الدور ${n}`), baths: (n: number) => (n === 1 ? 'حمام واحد' : n === 2 ? 'حمامين' : `${n} حمامات`), ready: 'استلام فوري', later: 'تحت الإنشاء', inst: 'بالتقسيط',
  pickTime: 'اختار معاد', noTimes: 'مفيش مواعيد فاضية الأسبوع ده. سيب رقمك ونكلمك.', yourName: 'الاسم', phone: 'الموبايل', agree: 'موافق إن نوّار تكلمني بخصوص طلبي.', confirm: 'تأكيد المعاد', sendCall: 'ابعت الرقم',
  booked: (w: string, a: string) => `تم حجز المعاينة ${w} مع ${a}.`, called: (a: string | null) => (a ? `${a} من فريقنا هيكلمك.` : 'وصلنا طلبك، وحد من فريقنا هيكلمك.'), callTitle: 'حد من فريقنا يكلمك', callText: 'تحب حد من فريقنا يكلمك؟ هيوصله اللي كتبته والبيوت اللي ظهرت لك، من غير ما تعيد الكلام.',
  errors: { phone: 'راجع رقم الموبايل. لو مش مصري، اكتبه بكود البلد.', taken: 'المعاد ده اتحجز حالًا. اختار معاد تاني.', too_many: 'رسايل كتير في وقت قصير. جرّب بعد كام دقيقة.', not_found: 'المحادثة دي مش موجودة. ابدأ من جديد.', other: 'حصلت مشكلة ومقدرناش نكمل. جرّب تاني.', time: 'اختار معاد الأول.' } as Record<string, string>,
}
const en: typeof ar = {
  name: 'Nawwar Homes', other: 'العربية', title: 'Describe the home you have in mind, in your own words.', concept: 'A concept project. The agency, homes and prices are invented.',
  box: 'Your message', send: 'Send', sending: 'Searching…', hint: 'For example the area, your budget and what matters to you', examples: 'Or try one of these:',
  samples: ['3 bedroom flat in Maadi or Heliopolis up to 7 million, we can stretch a little. Near a good school, sunny, not ground floor', 'Flat to rent in Maadi, 2 bedrooms up to 35k, quiet and close to the metro', 'A villa in Zayed with a garden, must have a pool'],
  brief: 'What we understood', undo: 'Remove', must: 'must', clear: 'Start again', results: 'Closest to what you wrote', shown: (n) => `The first ${n}, best first`, home: 'Home', close: 'Close', details: 'Details', book: 'Book a viewing', call: 'Call me', any: 'No preference', none: 'No results',
  yes: 'Yes', no: 'Not listed', nearest: 'Closest in the description', notSaid: 'Not in the description. Ask the agent.', over: (p) => `${p} over budget`, inBudget: 'Within budget', moreRooms: (n) => `${n} more ${n === 1 ? 'bedroom' : 'bedrooms'}`, month: 'a month',
  relax: 'If you change one thing:', relaxTo: { budget: (p: string) => `Budget up to ${p}`, bedrooms: (r: string) => `${r} or more`, areas: 'Any area', types: 'Any type', size: 'Any size', floor: 'Any floor', ready: 'Not ready yet is fine', installments: 'No installments', wishes: 'Musts become preferences' },
  floor: (n) => (n === null ? 'Detached or own entrance' : n === 0 ? 'Ground floor' : `Floor ${n}`), baths: (n) => `${n} ${n === 1 ? 'bathroom' : 'bathrooms'}`, ready: 'Ready now', later: 'Being built', inst: 'Installments',
  pickTime: 'Choose a time', noTimes: 'No free times this week. Leave your number and we’ll call you.', yourName: 'Name', phone: 'Mobile number', agree: 'Nawwar may contact me about my request.', confirm: 'Confirm the time', sendCall: 'Send my number',
  booked: (w, a) => `Your viewing is booked for ${w} with ${a}.`, called: (a) => (a ? `${a} from our team will call you.` : 'We have your request, and someone from our team will call you.'), callTitle: 'Get a call from our team', callText: 'Prefer to talk? Our team will see what you wrote and the homes you were shown, so you don’t have to repeat yourself.',
  errors: { phone: 'Check the number. If it isn’t Egyptian, add the country code.', taken: 'That time was just taken. Please choose another.', too_many: 'That was a lot of messages at once. Try again in a few minutes.', not_found: 'This conversation no longer exists. Please start again.', other: 'Something went wrong. Please try again.', time: 'Choose a time first.' },
}
export const words: Record<Lang, typeof ar> = { ar, en }

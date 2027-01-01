// The office page in Arabic and English.
const T = {
  name: ['مكان', 'Makan'], sign_in_title: ['صفحة الاستقبال', 'Reception desk'], your_name: ['اسمك', 'Your name'], password: ['كلمة السر', 'Password'], sign_in: ['دخول', 'Sign in'], sign_out: ['خروج', 'Sign out'],
  day: ['المواعيد', 'Appointments'], list: ['قايمة الانتظار', 'Waiting list'], other: ['English', 'العربية'], back: ['رجوع', 'Go back'],
  offline: ['الاتصال مقطوع. بنحاول تاني، والعروض شغالة عادي.', 'No connection. Trying again. Offers carry on in the meantime.'],
  no_ai: ['الردود بتتقري بقوايم كلمات، من غير ذكاء اصطناعي', 'Replies read by word lists, no AI connected'], ai: ['الردود بيقراها {0}', 'Replies read by {0}'],
  pick: ['اضغط على أي معاد علشان تلغيه. «مكان» هيعرضه على قايمة الانتظار.', 'Select an appointment to cancel it. Makan offers the free slot to the waiting list.'],
  nothing: ['مفيش مواعيد في اليوم ده.', 'No appointments on this day.'],
  cancel: ['إلغاء المعاد', 'Cancel appointment'], cancel_ask: ['نلغي معاد {0}؟', 'Cancel {0}’s appointment?'], cancel_text: ['المعاد هيتعرض فورًا على اللي مناسب ليهم في قايمة الانتظار.', 'The slot is offered to suitable people on the waiting list straight away.'],
  free: ['معاد فاضي', 'Free slot'], open: ['بيفكروا دلوقتي: {0}', '{0} deciding now'], preparing: ['بنختار مين نسأله', 'Choosing who to ask'], unfilled: ['محتاج حد يتصل', 'Needs a phone call'],
  title_open: ['بنعرض المعاد', 'Offering this slot'], title_filled: ['المعاد اتحجز باسم {0}', '{0} has this slot'], title_unfilled: ['المعاد لسه فاضي', 'Still free'], title_closed: ['مقفول', 'Kept free'],
  too_late: ['الوقت قليل على الرسايل. اتصل بحد من اللي تحت.', 'Too little time for messages. Call someone from the list below.'], nobody_left: ['سألنا كل اللي المعاد يناسبهم، ومحدش أخده لسه.', 'Everyone it suits has been asked, and nobody took it yet.'],
  round: ['الجولة {0}', 'Round {0}'], left: ['باقي {0}', '{0} left'],
  queued: ['بيتبعت', 'Sending'], sent: ['مستنيين الرد', 'Deciding'], accepted: ['تم الحجز', 'Booked it'], declined: ['مش مناسب', 'Said no'], expired: ['مفيش رد', 'No answer'], gone: ['المعاد راح', 'Too late'], undelivered: ['الرسالة ماوصلتش', 'Not delivered'],
  urgent: ['مستعجل', 'Urgent'], waited: ['في القايمة من {0}', 'Waiting {0}'], asked_for_doctor: ['طلب الدكتور ده', 'Asked for this doctor'], moves_up: ['بدل معاد {0}', 'Gives up {0}'],
  call: ['تقدر تتصل بـ', 'People you can call'], book: ['احجز', 'Book'], book_ask: ['نحجز المعاد لـ {0}؟', 'Book this slot for {0}?'], book_text: ['أي عرض مفتوح لنفس المعاد هيتقفل.', 'Any open offers for this slot will end.'], close: ['سيبه فاضي', 'Keep it free'],
  happened: ['اللي حصل', 'What happened'],
  e_freed: ['المعاد فضي', 'Slot became free'], e_asked: ['سألنا {0}', 'Asked {0}'], e_no_answer: ['مفيش رد من {0} في الوقت', '{0} didn’t answer in time'], e_said_yes: ['{0}: أيوه', '{0} said yes'], e_said_no: ['{0}: لأ', '{0} said no'], e_too_late: ['رد متأخر من {0}', '{0} answered too late'], e_undelivered: ['الرسالة ماوصلتش لـ {0}', '{0} couldn’t be reached'],
  e_waits_for_morning: ['مستنيين الصبح، مفيش رسايل بالليل', 'Waiting for the morning, no messages at night'], e_filled: ['المعاد اتحجز', 'Slot filled'], e_unfilled: ['محتاج الاستقبال', 'Handed to the reception'], e_closed: ['الاستقبال قفله', 'Kept free by the reception'],
  needs: ['محتاجينك', 'Needs you'], done: ['تم', 'Done'], show: ['افتح المعاد', 'Open the slot'],
  a_medical: ['رسالة طبية من {0}. اتصل دلوقتي.', 'Medical message from {0}. Call now.'], a_question: ['سؤال من {0}', '{0} has a question'], a_unread: ['ماقدرناش نقرا رد {0}', 'Couldn’t read {0}’s reply'], a_unclear: ['رد {0} مش واضح', '{0}’s reply isn’t clear'], a_unfilled: ['معاد {0} لسه فاضي', 'The slot {0} is still free'],
  a_undelivered: ['رسالة ماوصلتش لـ {0}', 'A message to {0} wasn’t delivered'], a_clash: ['تعارض في مواعيد {0}', '{0} has another appointment at that time'], a_changed_mind: ['تراجع عن الحجز: {0}', '{0} booked, then said no'], a_wants_to_cancel: ['طلب إلغاء من {0}', '{0} wants to cancel an appointment'],
  list_title: ['مين مستني معاد أقرب', 'Who is waiting for a sooner time'], list_intro: ['المستعجل الأول، وبعده اللي مستني من زمان.', 'Urgent first, then whoever has waited longest.'],
  any_doctor: ['أي دكتور', 'Any doctor'], between: ['من {0} لـ {1}', 'Between {0} and {1}'], after: ['بعد {0}', 'After {0}'], before: ['قبل {0}', 'Before {0}'], needs_notice: ['لازم {0} قبلها', 'Needs {0} notice'], has: ['محجوز {0}', 'Booked {0}'], offers: ['عدد العروض: {0}', 'Offers so far: {0}'], remove: ['شيل', 'Remove'], remove_ask: ['نشيل {0} من القايمة؟', 'Remove {0} from the list?'], remove_text: ['المكان في القايمة هيضيع.', 'They lose their place.'],
  add: ['إضافة للقايمة', 'Add to the list'], phone: ['الموبايل', 'Mobile'], service: ['الخدمة', 'Service'], doctor: ['الدكتور', 'Doctor'], from: ['من الساعة', 'From'], to: ['لحد الساعة', 'To'], notice: ['ممكن الحضور خلال', 'Can come within'], language: ['لغة الرسايل', 'Message language'],
  urgent_label: ['مستعجل، بقرار من العيادة', 'Urgent, decided by the clinic'], agreed: ['المريض وافق على رسايل واتساب', 'The patient agreed to WhatsApp messages'], added: ['{0} بقى في القايمة.', '{0} is on the list.'], wrong: ['ماقدرناش نحفظ. راجع البيانات.', 'This couldn’t be saved. Check the details.'],
}
export let lang = 'ar'
try { lang = localStorage.makanLang === 'en' ? 'en' : 'ar' } catch { /* private mode */ }
export const setLang = (l) => { lang = l; try { localStorage.makanLang = l } catch { /* private mode */ } }
export const t = (key, ...v) => (T[key]?.[lang === 'ar' ? 0 : 1] ?? key).replace(/\{(\d)\}/g, (_, i) => v[i])
const fmt = (o) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { timeZone: 'Africa/Cairo', ...o })
export const clock = (d) => fmt({ hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(d))
export const clockSeconds = (d) => fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date(d))
export const dayName = (d) => fmt({ weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(d))
export const dayTime = (d) => `${fmt({ weekday: 'long', day: 'numeric', month: 'short' }).format(new Date(d))} ${clock(d)}`
/** 1 يوم, 3 أيام, 2 hours… */
export function span(minutes) {
  const [n, unit] = minutes >= 1440 ? [Math.floor(minutes / 1440), 'day'] : minutes >= 60 ? [Math.round(minutes / 60), 'hour'] : [Math.round(minutes), 'minute']
  return new Intl.NumberFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { style: 'unit', unit, unitDisplay: 'long' }).format(n)
}

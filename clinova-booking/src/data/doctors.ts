import type { Time } from '../lib/time'

export const specialties = [
  { slug: 'general', name: 'General practice', when: 'New symptoms, prescriptions, check-ups, or when you are not sure who to see.' },
  { slug: 'children', name: 'Children', when: 'Fevers, growth, vaccines and everything else, from birth to 15.' },
  { slug: 'heart', name: 'Heart', when: 'High blood pressure, palpitations, or heart disease in the family.' },
  { slug: 'skin', name: 'Skin', when: 'Acne, eczema, changing moles and hair loss.' },
  { slug: 'bones', name: 'Bones and joints', when: 'Back pain, sports injuries and knees that no longer like stairs.' },
  { slug: 'women', name: 'Women’s health', when: 'Pregnancy, contraception, painful periods and menopause.' },
  { slug: 'digestion', name: 'Digestion', when: 'Reflux, bloating, food reactions and ongoing stomach pain.' },
  { slug: 'mind', name: 'Mental health', when: 'Anxiety, low mood, poor sleep and burnout.' },
] as const

export type SpecialtySlug = (typeof specialties)[number]['slug']
export const getSpecialty = (slug?: string | null) => specialties.find((s) => s.slug === slug)

export interface Doctor {
  slug: string
  name: string
  specialty: SpecialtySlug
  role: string
  since: number
  languages: string[]
  fee: number
  /** Minutes per appointment. */
  length: number
  /** Working blocks per weekday, where 1 is Monday and 6 is Saturday. */
  hours: Partial<Record<number, [Time, Time][]>>
  intro: string
  helps: string[]
  training: string[]
}

type Hours = Doctor['hours']
const on = (days: number[], ...blocks: [Time, Time][]): Hours => Object.fromEntries(days.map((d) => [d, blocks]))

export const doctors: Doctor[] = [
  { slug: 'helen-marsh', name: 'Dr Helen Marsh', specialty: 'general', role: 'General practitioner', since: 2004, languages: ['English', 'French'], fee: 350, length: 20,
    hours: { ...on([1, 2, 3, 4], ['08:00', '12:20'], ['13:20', '16:00']), ...on([6], ['09:00', '13:00']) },
    intro: 'Most visits start with a question Dr Marsh always asks: what were you hoping we could sort out today? Appointments cover one or two problems properly, not five in a hurry.',
    helps: ['Check-ups and blood tests', 'Long-term conditions', 'Repeat prescriptions', 'Referrals'], training: ['MB ChB, medicine', 'Postgraduate training in general practice'] },
  { slug: 'kwame-asante', name: 'Dr Kwame Asante', specialty: 'general', role: 'General practitioner', since: 2015, languages: ['English'], fee: 320, length: 20,
    hours: { ...on([1, 3, 5], ['12:00', '16:00'], ['16:40', '20:00']), ...on([2, 4], ['15:00', '20:00']) },
    intro: 'Dr Asante runs the late clinic, for people who can’t get away from work before five. A good first stop if you are not sure which specialist you need.',
    helps: ['Coughs, colds and infections', 'Travel health', 'Sleep and tiredness', 'Men’s health'], training: ['MB ChB, medicine', 'Diploma in travel medicine'] },
  { slug: 'thandi-moyo', name: 'Dr Thandi Moyo', specialty: 'children', role: 'Paediatrician', since: 2011, languages: ['English', 'Portuguese'], fee: 420, length: 30,
    hours: { ...on([1, 2, 4, 5], ['08:30', '12:30'], ['14:00', '17:00']), ...on([6], ['09:00', '15:00']) },
    intro: 'Dr Moyo examines teddy first if that helps. Parents leave with a written plan: what to watch for, what to do about it and when to come back.',
    helps: ['Fevers and rashes', 'Vaccines', 'Growth and feeding', 'Asthma'], training: ['MB ChB, medicine', 'Specialist training in paediatrics'] },
  { slug: 'marcus-bell', name: 'Dr Marcus Bell', specialty: 'children', role: 'Paediatrician', since: 2017, languages: ['English', 'Spanish'], fee: 380, length: 30,
    hours: { ...on([1, 3], ['13:00', '19:00']), ...on([2, 4], ['09:00', '13:00']), ...on([5], ['13:00', '18:00']) },
    intro: 'Dr Bell sees many school-age children, often after school. Teenagers are welcome to spend part of the visit on their own.',
    helps: ['Allergies', 'Stomach aches', 'Sleep and behaviour', 'Sports check-ups'], training: ['MD, medicine', 'Specialist training in paediatrics'] },
  { slug: 'omar-rahman', name: 'Dr Omar Rahman', specialty: 'heart', role: 'Cardiologist', since: 2009, languages: ['English', 'Arabic', 'Urdu'], fee: 600, length: 40,
    hours: { ...on([1, 2, 4], ['09:00', '13:00'], ['14:00', '17:20']), ...on([3], ['14:00', '19:20']) },
    intro: 'A first visit includes a heart tracing, so you leave with a result and not only another appointment. Bring a list of anything you take.',
    helps: ['High blood pressure', 'Palpitations', 'Cholesterol', 'Family risk'], training: ['MBBS, medicine', 'Specialist training in cardiology'] },
  { slug: 'sara-qureshi', name: 'Dr Sara Qureshi', specialty: 'skin', role: 'Dermatologist', since: 2014, languages: ['English', 'Urdu', 'Hindi'], fee: 500, length: 20,
    hours: { ...on([2, 3, 5], ['10:00', '14:00'], ['15:00', '18:00']), ...on([6], ['09:00', '14:00']) },
    intro: 'Dr Qureshi prefers short routines that people actually keep. If a mole worries you, book the first free time and mention it in the form.',
    helps: ['Acne', 'Eczema and psoriasis', 'Mole checks', 'Hair loss'], training: ['MBBS, medicine', 'Specialist training in dermatology'] },
  { slug: 'daniel-tan', name: 'Dr Daniel Tan', specialty: 'bones', role: 'Orthopaedic doctor', since: 2012, languages: ['English', 'Mandarin', 'Malay'], fee: 550, length: 30,
    hours: { ...on([1, 4], ['08:00', '13:00']), ...on([2, 5], ['12:00', '18:00']) },
    intro: 'Dr Tan treats most joint pain without surgery, and says so early. Wear something you can move in, because you will be asked to.',
    helps: ['Back and neck pain', 'Knee and hip pain', 'Sports injuries', 'Fracture follow-up'], training: ['MBBS, medicine', 'Specialist training in orthopaedics'] },
  { slug: 'priya-nair', name: 'Dr Priya Nair', specialty: 'women', role: 'Gynaecologist', since: 2008, languages: ['English', 'Hindi', 'Malayalam'], fee: 520, length: 30,
    hours: { ...on([1, 3, 4], ['09:00', '13:00'], ['14:00', '17:00']), ...on([6], ['10:00', '14:00']) },
    intro: 'Unhurried appointments where no question is too small. You can bring someone with you, or ask for a nurse to be in the room.',
    helps: ['Pregnancy care', 'Contraception', 'Painful or heavy periods', 'Menopause'], training: ['MBBS, medicine', 'Specialist training in obstetrics and gynaecology'] },
  { slug: 'yusuf-aydin', name: 'Dr Yusuf Aydin', specialty: 'digestion', role: 'Gastroenterologist', since: 2013, languages: ['English', 'Turkish', 'Arabic'], fee: 560, length: 30,
    hours: { ...on([2, 3], ['08:00', '12:00'], ['13:00', '16:00']), ...on([5], ['08:00', '12:00']) },
    intro: 'Dr Aydin will ask what you ate, and won’t judge the answer. A week of notes on meals and symptoms makes the first visit twice as useful.',
    helps: ['Reflux and heartburn', 'Bloating', 'Food reactions', 'Irritable bowel'], training: ['MD, medicine', 'Specialist training in gastroenterology'] },
  { slug: 'elena-vargas', name: 'Dr Elena Vargas', specialty: 'mind', role: 'Psychiatrist', since: 2006, languages: ['English', 'Spanish'], fee: 650, length: 50,
    hours: { ...on([1, 3], ['10:00', '13:20'], ['14:10', '18:20']), ...on([4], ['12:00', '19:30']) },
    intro: 'The first appointment is a conversation, not a test. You decide how much to share, and medication is only one of the options.',
    helps: ['Anxiety and panic', 'Low mood', 'Sleep', 'Burnout'], training: ['MD, medicine', 'Specialist training in psychiatry'] },
]

export const getDoctor = (slug?: string | null) => doctors.find((d) => d.slug === slug)
export const allLanguages = [...new Set(doctors.flatMap((d) => d.languages))].sort()
export const childAge = 16

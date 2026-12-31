export const topics = {
  piece: 'A question about a piece',
  appointment: 'An appointment at the atelier',
  repair: 'A repair or alteration',
  press: 'Press and stockists',
} as const

export type Topic = keyof typeof topics

export interface Enquiry {
  name: string
  email: string
  topic: Topic
  piece: string
  size: string
  date: string
  message: string
}

export type EnquiryErrors = Partial<Record<keyof Enquiry, string>>

/** Local calendar date as YYYY-MM-DD, the format date inputs use. */
export function isoDate(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function validateEnquiry(values: Enquiry, today = new Date()): EnquiryErrors {
  const errors: EnquiryErrors = {}
  if (values.name.trim().length < 2) errors.name = 'Enter your name.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email.trim())) errors.email = 'Enter an email address like name@example.com.'
  if (values.topic === 'piece' && !values.piece) errors.piece = 'Choose the piece you have in mind.'
  if (values.topic === 'appointment') {
    const day = new Date(`${values.date}T12:00`).getDay()
    if (!values.date) errors.date = 'Choose a day for your visit.'
    else if (values.date <= isoDate(today)) errors.date = 'Choose a day from tomorrow onwards.'
    else if (day === 0 || day === 1) errors.date = 'The atelier is closed on Sunday and Monday. Choose another day.'
  }
  if (values.message.trim().length < 10) errors.message = 'Tell us a little more, at least 10 characters.'
  return errors
}

const KEY = 'lune:enquiries'

/** Concept site: enquiries stay in this browser. Replace this function with an API call to go live. */
export function saveEnquiry(values: Enquiry) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    localStorage.setItem(KEY, JSON.stringify([...(Array.isArray(saved) ? saved : []), { ...values, sentAt: new Date().toISOString() }]))
  } catch {
    // Storage can be full or blocked. The confirmation doesn't depend on it.
  }
}

import { childAge, type Doctor } from '../data/doctors'
import type { Patient } from '../store/bookings'
import { demoAge } from './demo'
import { isDay, type Day } from './time'

export interface PatientForm { name: string; birth: string; phone: string; email: string; firstVisit: '' | 'yes' | 'no'; reason: string; agree: boolean }
export type PatientErrors = Partial<Record<keyof PatientForm, string>>
export const emptyForm: PatientForm = { name: '', birth: '', phone: '', email: '', firstVisit: '', reason: '', agree: false }
export const fieldOrder: (keyof PatientForm)[] = ['name', 'birth', 'phone', 'email', 'firstVisit', 'reason', 'agree']

export function validate(f: PatientForm, doctor: Doctor, day: Day, today: Day): PatientErrors {
  const e: PatientErrors = {}
  if (f.name.trim().split(/\s+/).length < 2 || f.name.trim().length < 4) e.name = 'Enter a first and last name.'
  if (!isDay(f.birth) || f.birth > today || f.birth < '1900-01-01') e.birth = 'Enter a real date of birth.'
  else {
    const age = demoAge(f.birth, day)
    if (doctor.specialty === 'children' && age >= childAge) e.birth = `${doctor.name} sees patients under ${childAge}. Choose another doctor for an adult.`
    if (doctor.specialty !== 'children' && doctor.specialty !== 'general' && age < childAge) e.birth = `${doctor.name} sees patients of ${childAge} and over. Choose a children’s doctor.`
  }
  if (!/^\+?[\d\s()-]+$/.test(f.phone.trim()) || f.phone.replace(/\D/g, '').length < 8 || f.phone.replace(/\D/g, '').length > 15) e.phone = 'Enter a phone number with 8 to 15 digits.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = 'Enter an email address like name@example.com.'
  if (!f.firstVisit) e.firstVisit = 'Tell us if this is a first visit.'
  if (f.reason.trim().length < 3) e.reason = 'Add a few words, so the doctor can prepare.'
  if (!f.agree) e.agree = 'Tick the box to continue.'
  return e
}

export const toPatient = (f: PatientForm): Patient => ({ name: f.name.trim().replace(/\s+/g, ' '), birth: f.birth, phone: f.phone.trim(), email: f.email.trim(), firstVisit: f.firstVisit === 'yes', reason: f.reason.trim() })

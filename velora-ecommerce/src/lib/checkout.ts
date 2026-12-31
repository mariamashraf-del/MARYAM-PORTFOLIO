export interface Address { email: string; name: string; phone: string; country: string; city: string; street: string; postcode: string; note: string }
export type AddressErrors = Partial<Record<keyof Address, string>>

export const emptyAddress: Address = { email: '', name: '', phone: '', country: '', city: '', street: '', postcode: '', note: '' }
export const countries = ['Bahrain', 'Egypt', 'Jordan', 'Kuwait', 'Oman', 'Qatar', 'Saudi Arabia', 'United Arab Emirates', 'United Kingdom', 'United States']
const postcodeRequired = ['United Kingdom', 'United States']

export const fieldOrder: (keyof Address)[] = ['email', 'name', 'phone', 'country', 'city', 'street', 'postcode']

export function validateAddress(a: Address): AddressErrors {
  const errors: AddressErrors = {}
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a.email.trim())) errors.email = 'Enter an email address like name@example.com.'
  if (a.name.trim().split(/\s+/).join('').length < 3) errors.name = 'Enter your full name.'
  if (!/^\+?[\d\s()-]+$/.test(a.phone.trim()) || a.phone.replace(/\D/g, '').length < 8) errors.phone = 'Enter a phone number with at least 8 digits.'
  if (!countries.includes(a.country)) errors.country = 'Choose a country.'
  if (a.city.trim().length < 2) errors.city = 'Enter a city.'
  if (a.street.trim().length < 5) errors.street = 'Enter a street and building number.'
  if (postcodeRequired.includes(a.country) && a.postcode.trim().length < 4) errors.postcode = 'Enter a postcode.'
  return errors
}

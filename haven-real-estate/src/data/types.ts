export const types = ['House', 'Villa', 'Apartment', 'Townhouse'] as const
export type HomeType = (typeof types)[number]
export const regions = ['Atlantic Seaboard', 'City Bowl', 'Southern Suburbs', 'South Peninsula'] as const
export type Region = (typeof regions)[number]
export const features = ['Pool', 'Sea view', 'Mountain view', 'Garden', 'Garage', 'Fireplace', 'Study', 'Solar and battery', 'Pets welcome', 'Lift'] as const
export type Feature = (typeof features)[number]
export const statuses = ['For sale', 'Under offer', 'Sold'] as const
export type Status = (typeof statuses)[number]

/** `src` is the name of a photo in public/images, or a data address for a photo added in the office. */
export interface Picture { src: string; alt: string }
export interface Home {
  id: string
  name: string
  type: HomeType
  suburb: string
  region: Region
  lat: number
  lon: number
  /** In rand. */
  price: number
  beds: number
  baths: number
  parking: number
  /** Square metres. Land is 0 for homes without their own plot. */
  floor: number
  land: number
  year: number
  features: Feature[]
  summary: string
  text: string
  photos: Picture[]
  agent: string
  status: Status
  /** The day it was listed, as YYYY-MM-DD. */
  listed: string
}
export interface Agent { id: string; name: string; role: string; regions: Region[]; languages: string[]; since: number; phone: string; email: string; about: string }

export const topics = ['Viewing', 'Question', 'Buying', 'Selling'] as const
export type Topic = (typeof topics)[number]
export const enquiryStates = ['New', 'Replied', 'Closed'] as const
export type EnquiryState = (typeof enquiryStates)[number]
export interface Enquiry { id: string; at: string; topic: Topic; name: string; email: string; phone: string; message: string; home?: { id: string; name: string }; agent: string; day?: string; part?: string; region?: Region; state: EnquiryState }

import type { Agent, Region } from './types'

const mail = (name: string) => `${name.split(' ')[0].toLowerCase()}@haven.example`
const agent = (id: string, name: string, role: string, regions: Region[], languages: string[], since: number, line: string, about: string): Agent => ({ id, name, role, regions, languages, since, phone: `+27 21 555 01${line}`, email: mail(name), about })

export const agents: Agent[] = [
  agent('zanele-khumalo', 'Zanele Khumalo', 'Partner, city apartments', ['Atlantic Seaboard'], ['English', 'isiZulu', 'isiXhosa'], 2011, '12', 'Zanele reads body-corporate minutes for fun, and has talked more than one buyer out of a building with a bad roof. Ask about levies, lifts and what the neighbours are planning.'),
  agent('peter-vanwyk', 'Peter van Wyk', 'Partner, family homes', ['Southern Suburbs'], ['English', 'Afrikaans'], 1998, '14', 'Peter grew up in Newlands and trained as a builder before selling houses. Expect a torch, a ladder and a straight answer about damp.'),
  agent('luca-marais', 'Luca Marais', 'Coastal villas', ['Atlantic Seaboard'], ['English', 'Afrikaans', 'Italian'], 2016, '17', 'Luca looks after a short list of houses between Bantry Bay and Llandudno, and shows them in the wind as well as the sun.'),
  agent('naledi-mokoena', 'Naledi Mokoena', 'Harbour and beach homes', ['South Peninsula'], ['English', 'Sesotho'], 2018, '19', 'Naledi lives in Muizenberg and swims before work. Ask which streets flood, which get the last sun and where the school bus stops.'),
  agent('daniel-petersen', 'Daniel Petersen', 'First homes and lofts', ['City Bowl', 'Southern Suburbs'], ['English', 'Afrikaans'], 2020, '21', 'Daniel helps people buy for the first time. That means explaining bonds and transfer costs in plain words, as often as needed.'),
  agent('leila-abrahams', 'Leila Abrahams', 'Selling and valuations', ['City Bowl', 'Atlantic Seaboard'], ['English', 'Afrikaans', 'Arabic'], 2014, '23', 'Leila values homes and prepares them for sale. A visit takes an hour and ends with a written figure and the reasons for it.'),
]
export const getAgent = (id: string) => agents.find((a) => a.id === id)
/** Who answers when a message isn't about one home. */
export const sellingAgent = 'leila-abrahams'
export const office = { name: 'Haven', street: '27 Harbour Row', city: 'Cape Town', phone: '+27 21 555 0100', email: 'hello@haven.example', hours: 'Monday to Friday 8:30 to 17:30, Saturday 9:00 to 13:00' }

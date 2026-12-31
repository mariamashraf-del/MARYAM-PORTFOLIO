import { photo } from './photo'
import type { Collection } from './types'

export const collections: Collection[] = [
  {
    slug: 'new',
    name: 'New Moon',
    tone: 'Black',
    summary: 'Everything we make in black, from a sheer blouse to a hand-finished evening dress.',
    description:
      'The year opens in the dark. With no colour to lean on, New Moon is decided by surface: matte wool beside glossed leather, sheer chiffon beside dense knit.',
    photo: photo('sheer-blouse', 'Woman in a sheer black blouse against a charcoal backdrop', '50% 30%'),
    background: '#2c2d32',
    ink: '#f1f2f3',
  },
  {
    slug: 'crescent',
    name: 'Crescent',
    tone: 'Grey and pattern',
    summary: 'The first light: pale ribs, fine stripes and checks woven from two yarns.',
    description:
      'As the light returns, black begins to break up. Stripes, houndstooth and windowpane checks do the work here, with one quiet grey knit to rest the eye.',
    photo: photo('rib-knit', 'Person pulling a pale grey ribbed sweater over their head', '50% 40%'),
    background: '#d4d5d6',
    ink: '#15181e',
  },
  {
    slug: 'half',
    name: 'Half Moon',
    tone: 'Camel and sand',
    summary: 'Coats, a blazer and heavy knits in undyed and lightly toned wool.',
    description:
      'Halfway through the cycle comes our warmest work. The camel tones sit close to the natural colour of the fibre, so the cloth needs very little dye to get there.',
    photo: photo('long-coat', 'Man in a long camel coat and rust rollneck', '50% 20%'),
    background: '#d3c5bd',
    ink: '#15181e',
  },
  {
    slug: 'full',
    name: 'Full Moon',
    tone: 'White and ivory',
    summary: 'The year at its brightest, in ivory tailoring, white silk and open knits.',
    description:
      'White hides nothing. A crooked seam or a heavy hem shows at once, so Full Moon takes our cutters the longest and is always the smallest collection of the four.',
    photo: photo('ivory-blazer', 'Woman in an ivory blazer with a red flower at the lapel', '50% 25%'),
    background: '#d3cfc6',
    ink: '#15181e',
  },
]

export const getCollection = (slug?: string) => collections.find((c) => c.slug === slug)

export type CategorySlug = 'cleanse' | 'treat' | 'moisturise' | 'protect' | 'body'

export interface Category { slug: CategorySlug; name: string; line: string; description: string }

/** In the order they are used. Each has its own colour, set as --cleanse, --treat and so on in global.css. */
export const categories: Category[] = [
  { slug: 'cleanse', name: 'Cleanse', line: 'Milks, gels and balms', description: 'Take the day off without taking your skin with it. Nothing here foams for show.' },
  { slug: 'treat', name: 'Treat', line: 'Serums and exfoliants', description: 'One main active in each bottle, at a strength we tell you. Use one, or alternate two.' },
  { slug: 'moisturise', name: 'Moisturise', line: 'Creams for day and night', description: 'Four weights of moisture, from a gel that vanishes to a cream that stays until morning.' },
  { slug: 'protect', name: 'Protect', line: 'Daily sun care', description: 'Sunscreens made to be worn every day, so they sit well under make-up and leave no white cast.' },
  { slug: 'body', name: 'Body', line: 'Oil, milk and hand cream', description: 'The same care, from the neck down. Bigger bottles and slower textures.' },
]

export const getCategory = (slug?: string | null) => categories.find((c) => c.slug === slug)

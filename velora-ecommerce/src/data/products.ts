import type { CategorySlug } from './categories'

export const skinTypes = ['Dry', 'Oily', 'Sensitive', 'Dull'] as const
export type SkinType = (typeof skinTypes)[number]

export interface Product {
  slug: string
  name: string
  category: CategorySlug
  /** Prices are whole US cents, so totals never pick up rounding errors. */
  price: number
  size: string
  texture: 'cream' | 'gel'
  short: string
  description: string
  use: string
  ingredients: string
  skin: SkinType[]
  stock: number
  isNew?: boolean
  bestseller?: number
}

export const products: Product[] = [
  { slug: 'soft-start-milk-cleanser', name: 'Soft Start Milk Cleanser', category: 'cleanse', price: 2800, size: '150 ml', texture: 'cream', skin: ['Dry', 'Sensitive'], stock: 24, bestseller: 3,
    short: 'A quiet, creamy cleanse for mornings', description: 'A loose milk that lifts off sleep and sunscreen and leaves skin feeling the same as before, only clean. It has no fragrance and barely foams.',
    use: 'Massage two pumps over damp skin for thirty seconds, then rinse with lukewarm water.', ingredients: 'Oat milk, squalane, glycerin, allantoin' },
  { slug: 'clear-morning-gel-cleanser', name: 'Clear Morning Gel Cleanser', category: 'cleanse', price: 2400, size: '125 ml', texture: 'gel', skin: ['Oily'], stock: 31,
    short: 'Rinses shine away, never squeaks', description: 'A light gel with zinc and green tea for skin that is shiny by noon. It rinses quickly and doesn’t leave that tight, squeaky feeling.',
    use: 'Work a coin-sized amount into wet skin, morning and evening. Rinse well.', ingredients: 'Zinc PCA, green tea, glycerin, coconut-derived cleanser' },
  { slug: 'undo-cleansing-balm', name: 'Undo Cleansing Balm', category: 'cleanse', price: 3400, size: '90 g', texture: 'cream', skin: ['Dry', 'Dull'], stock: 12, bestseller: 6,
    short: 'Melts long-wear make-up in a minute', description: 'A firm balm that turns to oil in your hands and to milk under water. It takes off mascara and SPF without rubbing.',
    use: 'Warm a scoop between dry hands, massage over a dry face, then add water and rinse.', ingredients: 'Sunflower oil, shea butter, vitamin E, plum kernel oil' },
  { slug: 'petal-water-toner', name: 'Petal Water Toner', category: 'cleanse', price: 2600, size: '200 ml', texture: 'gel', skin: ['Sensitive', 'Dry'], stock: 18,
    short: 'A calming splash after washing', description: 'Rose water and panthenol to settle skin after cleansing and leave it just damp enough for serum.',
    use: 'Press a few drops into clean skin with your hands. No cotton needed.', ingredients: 'Damask rose water, panthenol, beta-glucan' },
  { slug: 'first-light-vitamin-c-serum', name: 'First Light Vitamin C Serum', category: 'treat', price: 5200, size: '30 ml', texture: 'gel', skin: ['Dull', 'Oily'], stock: 15, bestseller: 1,
    short: '12% vitamin C for tired-looking skin', description: 'A stable form of vitamin C that brightens over a few weeks and doesn’t sting. The tint you see comes from sea buckthorn, not dye.',
    use: 'Three or four drops on dry skin in the morning, before cream and sunscreen.', ingredients: 'Ascorbyl glucoside 12%, sea buckthorn, ferulic acid' },
  { slug: 'quiet-night-retinal-serum', name: 'Quiet Night Retinal Serum', category: 'treat', price: 5800, size: '30 ml', texture: 'gel', skin: ['Dull', 'Oily'], stock: 4, isNew: true,
    short: '0.05% retinal, buffered with squalane', description: 'Retinal helps to smooth the look of fine lines and uneven texture. We start low and buffer it, so you can keep using it.',
    use: 'A pea-sized amount two nights a week, building up slowly. Always wear SPF the next day. Not for use in pregnancy.', ingredients: 'Retinal 0.05%, squalane, bisabolol' },
  { slug: 'deep-drink-hyaluronic-serum', name: 'Deep Drink Hyaluronic Serum', category: 'treat', price: 4600, size: '30 ml', texture: 'gel', skin: ['Dry', 'Sensitive', 'Dull'], stock: 27, bestseller: 4,
    short: 'Three weights of hyaluronic acid', description: 'Water-light and slightly bouncy. Three sizes of hyaluronic acid hold moisture at the surface so cream has less work to do.',
    use: 'Four drops on damp skin, morning and night. Follow with cream.', ingredients: 'Hyaluronic acid 1.5%, panthenol, apricot water' },
  { slug: 'even-out-exfoliant', name: 'Even Out Acid Exfoliant', category: 'treat', price: 3800, size: '100 ml', texture: 'gel', skin: ['Oily', 'Dull'], stock: 0,
    short: '8% lactic acid for rough patches', description: 'A leave-on liquid that loosens dead skin so pores look clearer and make-up sits flatter.',
    use: 'Sweep over clean, dry skin two evenings a week. Do not combine with retinal on the same night.', ingredients: 'Lactic acid 8%, polyglutamic acid, liquorice root' },
  { slug: 'cloud-day-cream', name: 'Cloud Day Cream', category: 'moisturise', price: 4400, size: '50 ml', texture: 'cream', skin: ['Dry', 'Sensitive', 'Dull'], stock: 22, bestseller: 2,
    short: 'Whipped ceramides, matte in a minute', description: 'Looks rich in the jar and disappears on the face. Ceramides help skin hold on to water through a dry, air-conditioned day.',
    use: 'Smooth over face and neck after serum. Wait a minute before sunscreen.', ingredients: 'Ceramides NP and AP, squalane, white peony' },
  { slug: 'velvet-night-cream', name: 'Velvet Night Cream', category: 'moisturise', price: 5600, size: '50 ml', texture: 'cream', skin: ['Dry'], stock: 9,
    short: 'The heaviest thing we make', description: 'A dense overnight cream for skin that wakes up tight. It leaves a soft film that is gone by breakfast.',
    use: 'Warm a small amount between your fingers and press it on as the last step at night.', ingredients: 'Shea butter, ceramide EOP, evening primrose oil' },
  { slug: 'weightless-gel-cream', name: 'Weightless Gel Cream', category: 'moisturise', price: 4000, size: '50 ml', texture: 'gel', skin: ['Oily'], stock: 20, isNew: true,
    short: 'Oil-free moisture for shiny days', description: 'A cool gel that sinks in at once and keeps shine down with niacinamide. Good under make-up, better without it.',
    use: 'One or two pumps over the whole face, morning and evening.', ingredients: 'Niacinamide 4%, aloe, glycerin' },
  { slug: 'soft-focus-eye-cream', name: 'Soft Focus Eye Cream', category: 'moisturise', price: 3600, size: '15 ml', texture: 'cream', skin: ['Dry', 'Dull', 'Sensitive'], stock: 16,
    short: 'Caffeine and peptides, no shimmer', description: 'A smooth cream that takes the edge off a short night. It doesn’t travel into the eyes and doesn’t pill under concealer.',
    use: 'Tap a grain-of-rice amount along the bone under each eye.', ingredients: 'Caffeine, peptides, cucumber seed oil' },
  { slug: 'daily-veil-spf-50', name: 'Daily Veil SPF 50', category: 'protect', price: 3400, size: '50 ml', texture: 'cream', skin: ['Dry', 'Oily', 'Sensitive', 'Dull'], stock: 40, bestseller: 5,
    short: 'Sheer on every skin tone', description: 'A thin, milky sunscreen that sets without a white cast. The step that protects everything you did before it.',
    use: 'Two finger-lengths for face and neck, fifteen minutes before sun. Reapply every two hours outdoors.', ingredients: 'Broad-spectrum organic filters, vitamin E, glycerin' },
  { slug: 'sun-stick-spf-50', name: 'Sun Stick SPF 50', category: 'protect', price: 2800, size: '20 g', texture: 'cream', skin: ['Dry', 'Sensitive', 'Oily'], stock: 25,
    short: 'Reapply over make-up, without a mirror', description: 'A clear, dry stick for ears, noses and the top-up you usually skip. It lives in a bag and never leaks.',
    use: 'Four strokes on each area, then blend. Reapply every two hours outdoors.', ingredients: 'Broad-spectrum organic filters, candelilla wax, jojoba' },
  { slug: 'clear-day-spf-30-mist', name: 'Clear Day SPF 30 Mist', category: 'protect', price: 3000, size: '75 ml', texture: 'gel', skin: ['Oily', 'Dull'], stock: 6, isNew: true,
    short: 'A fine mist for afternoon top-ups', description: 'A weightless mist that refreshes sunscreen over make-up without disturbing it.',
    use: 'Hold at arm’s length with eyes closed and spray until skin is evenly damp. Use after a cream sunscreen, not instead of one.', ingredients: 'Broad-spectrum organic filters, green tea, hyaluronic acid' },
  { slug: 'slow-body-oil', name: 'Slow Body Oil', category: 'body', price: 4200, size: '100 ml', texture: 'gel', skin: ['Dry', 'Dull'], stock: 14,
    short: 'A dry oil with fig and cedar', description: 'Sinks in while you look for something to wear. The scent is green fig at first, and cedar an hour later.',
    use: 'Smooth over damp skin straight after a shower.', ingredients: 'Sweet almond oil, olive squalane, fig leaf, cedarwood' },
  { slug: 'everyday-body-milk', name: 'Everyday Body Milk', category: 'body', price: 3200, size: '300 ml', texture: 'cream', skin: ['Dry', 'Sensitive'], stock: 33,
    short: 'Light enough to get dressed after', description: 'A big bottle of simple, unscented moisture that a whole household can agree on.',
    use: 'Use all over, as often as you like.', ingredients: 'Oat oil, glycerin, urea 3%' },
  { slug: 'late-shift-hand-cream', name: 'Late Shift Hand Cream', category: 'body', price: 1800, size: '40 ml', texture: 'cream', skin: ['Dry', 'Sensitive', 'Oily', 'Dull'], stock: 45,
    short: 'For hands that wash forty times a day', description: 'Made with nurses in mind. It repairs dry knuckles and leaves nothing on your phone screen.',
    use: 'Massage in after washing, paying attention to the knuckles.', ingredients: 'Shea butter, urea 5%, pistachio oil' },
]

export const getProduct = (slug?: string | null) => products.find((p) => p.slug === slug)

export interface Routine { feeling: string; answer: string; skin: SkinType; steps: [string, string, string] }

export const routines: Routine[] = [
  { feeling: 'Tight', skin: 'Dry', answer: 'It needs water first, then something to hold it in.', steps: ['soft-start-milk-cleanser', 'deep-drink-hyaluronic-serum', 'velvet-night-cream'] },
  { feeling: 'Shiny', skin: 'Oily', answer: 'Keep washing light and moisture lighter. Shine often settles on its own.', steps: ['clear-morning-gel-cleanser', 'first-light-vitamin-c-serum', 'weightless-gel-cream'] },
  { feeling: 'Tired', skin: 'Dull', answer: 'A proper cleanse, some vitamin C and a cream that doesn’t weigh it down.', steps: ['undo-cleansing-balm', 'first-light-vitamin-c-serum', 'cloud-day-cream'] },
  { feeling: 'Easily upset', skin: 'Sensitive', answer: 'Do less, and do it gently. These three have no fragrance and no acids.', steps: ['soft-start-milk-cleanser', 'deep-drink-hyaluronic-serum', 'cloud-day-cream'] },
]

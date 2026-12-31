import { photo, type Photo } from './photo'

export const courses = ['Starters', 'Mains', 'Sides', 'Desserts', 'Drinks'] as const
export type Course = (typeof courses)[number]
export type Allergen = 'Gluten' | 'Dairy' | 'Egg' | 'Fish' | 'Shellfish' | 'Nuts' | 'Soy' | 'Sesame'

export interface Dish {
  slug: string
  name: string
  course: Course
  /** Egyptian pounds */
  price: number
  short: string
  description: string
  ingredients: string[]
  allergens: Allergen[]
  diet?: 'vegetarian' | 'vegan'
  /** Slug of a drink that suits the dish */
  pairing?: string
  signature?: boolean
  photo: Photo
}

export const dishes: Dish[] = [
  {
    slug: 'clams', name: 'Clams in Lime Broth', course: 'Starters', price: 340, pairing: 'mint-lime',
    short: 'Steamed open with garlic and green chilli',
    description: 'Clams from Alexandria, steamed to order in lime, garlic and green chilli. Bread arrives with it, because you will want the broth.',
    ingredients: ['clams', 'lime', 'garlic', 'green chilli', 'coriander', 'sourdough'], allergens: ['Shellfish', 'Gluten'],
    photo: photo('clams', 'Steel pan of steamed clams with lime on a dark table'),
  },
  {
    slug: 'pan-prawns', name: 'Pan Prawns', course: 'Starters', price: 390, pairing: 'iced-tea', signature: true,
    short: 'Red Sea prawns, brown garlic, parsley',
    description: 'Peeled Red Sea prawns that go from the flame to the table in the same clay pan, still spitting garlic butter.',
    ingredients: ['Red Sea prawns', 'butter', 'garlic', 'parsley', 'lemon'], allergens: ['Shellfish', 'Dairy'],
    photo: photo('prawns', 'Clay pan of garlic prawns with lemon and basil'),
  },
  {
    slug: 'dumplings', name: 'Three Dumplings', course: 'Starters', price: 260, diet: 'vegetarian', pairing: 'mint-lime',
    short: 'Spinach, leek and mushroom',
    description: 'A plate of three kinds: green spinach, steamed leek, and mushroom crisped on one side.',
    ingredients: ['wheat dough', 'spinach', 'leek', 'oyster mushroom', 'soy sauce', 'sesame oil'], allergens: ['Gluten', 'Soy', 'Sesame'],
    photo: photo('dumplings', 'Three bowls of green, steamed and fried dumplings'),
  },
  {
    slug: 'walnut-leaves', name: 'Walnut Leaves', course: 'Starters', price: 210, diet: 'vegetarian', pairing: 'smoked-orange',
    short: 'Bitter leaves, white cheese, olives',
    description: 'Bitter leaves and shaved carrot dressed in orange, with white cheese, black olives and toasted walnuts.',
    ingredients: ['curly endive', 'carrot', 'white cheese', 'black olives', 'walnuts', 'red onion', 'orange'], allergens: ['Dairy', 'Nuts'],
    photo: photo('leaves', 'Black plate of green leaves, white cheese, olives and walnuts', '40% 70%'),
  },
  {
    slug: 'steak', name: 'Cast-iron Steak', course: 'Mains', price: 890, pairing: 'smoked-orange', signature: true,
    short: '300 g flat iron, embered potatoes',
    description: 'Flat iron steak seared in cast iron and sliced before it reaches you, with potatoes cooked in the embers and blistered peppers.',
    ingredients: ['flat iron beef', 'new potatoes', 'green peppers', 'rosemary', 'beef dripping', 'sea salt'], allergens: [],
    photo: photo('steak', 'Sliced steak with roast potatoes and peppers on a cast-iron plate'),
  },
  {
    slug: 'black-plate-salmon', name: 'Black Plate Salmon', course: 'Mains', price: 760, pairing: 'mint-lime', signature: true,
    short: 'Skin-side roast, warm ribbon vegetables',
    description: 'Salmon roasted on the skin only, so the top stays just set, over ribbons of carrot, courgette and greens.',
    ingredients: ['salmon', 'carrot', 'courgette', 'pak choi', 'soy glaze', 'lime'], allergens: ['Fish', 'Soy'],
    photo: photo('salmon', 'Roast salmon over greens on a black plate in the dark'),
  },
  {
    slug: 'lamb-rump', name: 'Slow Lamb Rump', course: 'Mains', price: 820, pairing: 'blackberry-ice',
    short: 'Rested an hour, carved thick',
    description: 'Lamb rump rubbed with cumin, roasted low and rested for as long as it was cooked. Served pink with its own juices.',
    ingredients: ['lamb rump', 'cumin', 'garlic', 'olive oil', 'lamb jus'], allergens: [],
    photo: photo('lamb', 'Roast lamb carved into thick pink slices'),
  },
  {
    slug: 'whole-chicken', name: 'Whole Chicken for Two', course: 'Mains', price: 940, pairing: 'iced-tea',
    short: 'Roasted in the pan it is served in',
    description: 'A small brined chicken roasted whole with lemon. We bring it out in the pan and carve it beside you. Allow 45 minutes.',
    ingredients: ['whole chicken', 'lemon', 'butter', 'thyme', 'tomato relish'], allergens: ['Dairy'],
    photo: photo('chicken', 'Whole roast chicken in a cast-iron pan on dark wood'),
  },
  {
    slug: 'prawn-spaghetti', name: 'Prawn Spaghetti', course: 'Mains', price: 580, pairing: 'mint-lime',
    short: 'Burst tomatoes, chilli, basil',
    description: 'Spaghetti finished in the pan with prawn stock, tomatoes cooked until they burst, and enough chilli to notice.',
    ingredients: ['spaghetti', 'prawns', 'cherry tomatoes', 'chilli', 'basil', 'olive oil'], allergens: ['Gluten', 'Shellfish'],
    photo: photo('spaghetti', 'Black pan of spaghetti with prawns and cherry tomatoes'),
  },
  {
    slug: 'red-curry', name: 'Red Aubergine Curry', course: 'Mains', price: 420, diet: 'vegan', pairing: 'iced-tea',
    short: 'Coconut, Thai basil, bird’s eye chilli',
    description: 'Aubergine simmered in coconut and house-made red paste. The hottest dish on the menu, and we can’t turn it down.',
    ingredients: ['aubergine', 'coconut milk', 'red chilli paste', 'Thai basil', 'lime leaf'], allergens: ['Soy'],
    photo: photo('curry', 'White bowl of red curry with basil and dried chilli', '85% 50%'),
  },
  {
    slug: 'double-burger', name: 'Late Show Burger', course: 'Mains', price: 450, pairing: 'iced-tea',
    short: 'Two patties, aged cheddar, pickles',
    description: 'Two thin patties smashed on the hot plate until the edges go lacy, with aged cheddar and our own pickles.',
    ingredients: ['beef', 'aged cheddar', 'brioche bun', 'pickled cucumber', 'burnt onion sauce'], allergens: ['Gluten', 'Dairy', 'Egg'],
    photo: photo('burger', 'Double cheeseburger with pickles against a black background', '50% 55%'),
  },
  {
    slug: 'grain-bowl', name: 'Midnight Bowl', course: 'Mains', price: 380, diet: 'vegan', pairing: 'blackberry-ice',
    short: 'Quinoa, avocado, roast squash',
    description: 'Warm quinoa under avocado, roast squash, tomatoes and spiced beans, with a sharp onion dressing.',
    ingredients: ['quinoa', 'avocado', 'squash', 'tomatoes', 'black beans', 'red onion', 'kale'], allergens: [],
    photo: photo('grain-bowl', 'Dark blue bowl of quinoa, avocado and roast squash'),
  },
  {
    slug: 'dark-rye', name: 'Dark Rye and Smoked Butter', course: 'Sides', price: 110, diet: 'vegetarian',
    short: 'Baked here every afternoon',
    description: 'Dense rye and seeded sourdough from the afternoon bake, with butter smoked over the grill.',
    ingredients: ['rye flour', 'wheat flour', 'sunflower seeds', 'butter', 'sea salt'], allergens: ['Gluten', 'Dairy'],
    photo: photo('bread', 'Loaves of dark rye bread dusted with flour'),
  },
  {
    slug: 'warm-chickpeas', name: 'Warm Chickpeas', course: 'Sides', price: 160, diet: 'vegetarian',
    short: 'Peas, tomato, cold yoghurt',
    description: 'Chickpeas and green peas warmed in cumin oil, with chopped tomato, olives and a spoon of cold yoghurt.',
    ingredients: ['chickpeas', 'green peas', 'tomato', 'green olives', 'yoghurt', 'cumin', 'flatbread'], allergens: ['Dairy', 'Gluten'],
    photo: photo('chickpeas', 'Blue bowl of chickpeas, peas, tomato and yoghurt on wood'),
  },
  {
    slug: 'brownie', name: 'Hot Caramel Brownie', course: 'Desserts', price: 240, diet: 'vegetarian', pairing: 'coffee', signature: true,
    short: 'The caramel is poured at the table',
    description: 'Dark chocolate brownie under cold vanilla ice cream. We pour the caramel hot, at the table, and the rest is up to you.',
    ingredients: ['dark chocolate', 'butter', 'egg', 'wheat flour', 'vanilla ice cream', 'salted caramel'], allergens: ['Gluten', 'Dairy', 'Egg'],
    photo: photo('brownie', 'Hot caramel pouring over ice cream and a dark brownie', '50% 70%'),
  },
  {
    slug: 'raspberry-cake', name: 'Raspberry Layer Cake', course: 'Desserts', price: 220, diet: 'vegetarian', pairing: 'coffee',
    short: 'Almond sponge, whipped cream',
    description: 'Three thin layers of almond sponge with fresh raspberries pressed into the cream.',
    ingredients: ['ground almonds', 'wheat flour', 'egg', 'cream', 'raspberries'], allergens: ['Gluten', 'Dairy', 'Egg', 'Nuts'],
    photo: photo('raspberry-cake', 'Slice of raspberry layer cake on a black plate'),
  },
  {
    slug: 'burnt-brioche', name: 'Burnt Brioche', course: 'Desserts', price: 210, diet: 'vegetarian', pairing: 'coffee',
    short: 'Banana, blueberries, date syrup',
    description: 'Brioche soaked in custard and fried until the edges almost burn, stacked with banana, blueberries and date syrup.',
    ingredients: ['brioche', 'milk', 'egg', 'banana', 'blueberries', 'date syrup'], allergens: ['Gluten', 'Dairy', 'Egg'],
    photo: photo('brioche', 'Stack of fried brioche with banana and blueberries on a black plate'),
  },
  {
    slug: 'smoked-orange', name: 'Smoked Orange', course: 'Drinks', price: 150, diet: 'vegan',
    short: 'Black tea, burnt orange, rosemary',
    description: 'Cold black tea and orange, stirred over ice under a glass of rosemary smoke.',
    ingredients: ['black tea', 'orange', 'rosemary', 'orange blossom', 'bitter syrup'], allergens: [],
    photo: photo('smoked-orange', 'Amber drink with dried orange and rosemary in low light'),
  },
  {
    slug: 'blackberry-ice', name: 'Blackberry Ice', course: 'Drinks', price: 160, diet: 'vegan',
    short: 'Crushed ice, hibiscus, dried lemon',
    description: 'Blackberries and Aswan hibiscus over crushed ice, sharp enough to have with lamb.',
    ingredients: ['blackberries', 'hibiscus', 'lemon', 'mint'], allergens: [],
    photo: photo('blackberry', 'Dark red blackberry drink over crushed ice', '40% 50%'),
  },
  {
    slug: 'mango-martini', name: 'Mango, Straight Up', course: 'Drinks', price: 170, diet: 'vegan',
    short: 'Ismailia mango, passion fruit',
    description: 'Thick mango from Ismailia shaken hard with passion fruit and lime. Served very cold in a stemmed glass.',
    ingredients: ['mango', 'passion fruit', 'lime', 'mint'], allergens: [],
    photo: photo('mango', 'Bright mango drink in a stemmed glass against black'),
  },
  {
    slug: 'mint-lime', name: 'Mint and Lime', course: 'Drinks', price: 120, diet: 'vegan',
    short: 'Soda, crushed mint, not too sweet',
    description: 'A long glass of soda, lime and a full handful of mint.',
    ingredients: ['lime', 'mint', 'soda water', 'cane sugar'], allergens: [],
    photo: photo('mint', 'Tall glass of soda with mint and lime', '50% 60%'),
  },
  {
    slug: 'iced-tea', name: 'House Iced Tea', course: 'Drinks', price: 100, diet: 'vegan',
    short: 'Brewed overnight with lime',
    description: 'Black tea brewed cold for twelve hours, so it stays clear and never turns bitter.',
    ingredients: ['black tea', 'lime', 'cane sugar'], allergens: [],
    photo: photo('iced-tea', 'Glass of iced tea with lime on a wooden board', '50% 65%'),
  },
  {
    slug: 'coffee', name: 'Last Reel Coffee', course: 'Drinks', price: 90, diet: 'vegetarian',
    short: 'Flat white, or black over ice',
    description: 'A medium roast from a Cairo roastery. Tell us how you take it.',
    ingredients: ['coffee', 'whole milk or oat milk'], allergens: ['Dairy'],
    photo: photo('coffee', 'Three hands holding two flat whites and an iced coffee'),
  },
]

export const getDish = (slug?: string | null) => dishes.find((d) => d.slug === slug)

export interface MenuFilter {
  course: Course | null
  diet: 'vegetarian' | 'vegan' | null
  glutenFree: boolean
  nutFree: boolean
  search: string
}

export function filterDishes(all: Dish[], f: MenuFilter) {
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean)
  return all.filter((d) => {
    const text = [d.name, d.short, ...d.ingredients].join(' ').toLowerCase()
    return (
      (!f.course || d.course === f.course) &&
      (!f.diet || d.diet === 'vegan' || d.diet === f.diet) &&
      (!f.glutenFree || !d.allergens.includes('Gluten')) &&
      (!f.nutFree || !d.allergens.includes('Nuts')) &&
      words.every((w) => text.includes(w))
    )
  })
}

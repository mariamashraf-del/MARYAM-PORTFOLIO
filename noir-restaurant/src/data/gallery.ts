import { dishes } from './menu'
import { photo, type Photo } from './photo'

export type Scene = 'Room' | 'Kitchen' | 'Plates'
export const scenes: Scene[] = ['Room', 'Kitchen', 'Plates']

const plate = (slug: string) => {
  const dish = dishes.find((d) => d.slug === slug)!
  return { scene: 'Plates' as const, photo: { ...dish.photo, focus: undefined }, caption: dish.name }
}

export const gallery: { scene: Scene; photo: Photo; caption: string }[] = [
  { scene: 'Room', photo: photo('room', 'Dining room with glowing pleated lamps, dark blue ceiling and marble floor'), caption: 'The stalls, under the original lamps' },
  { scene: 'Kitchen', photo: photo('fire', 'Chef tossing a flaming pan in the kitchen'), caption: 'First orders of the evening' },
  plate('steak'),
  plate('smoked-orange'),
  { scene: 'Kitchen', photo: photo('hands', 'Hands chopping green herbs on a white board'), caption: 'Herbs are cut to order' },
  plate('brownie'),
  { scene: 'Room', photo: photo('tables', 'Long dark dining room with round wooden tables'), caption: 'The circle, before opening' },
  plate('raspberry-cake'),
  { scene: 'Kitchen', photo: photo('pass', 'Cooks at work behind the pass, seen in warm light'), caption: 'The pass, where the screen used to be' },
  plate('mango-martini'),
  { scene: 'Room', photo: photo('plate', 'Plated dish on a candlelit table set with glasses'), caption: 'Table twelve' },
  plate('black-plate-salmon'),
]

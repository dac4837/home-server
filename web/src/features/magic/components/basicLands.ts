import type { CardFace } from '../deck/model.ts'

// Preferred basic land printings for the "Add Card" quick picks (icons live in public/mtg).
export const BASIC_LANDS: readonly (CardFace & { icon: string })[] = [
  {
    name: 'Forest',
    icon: '/mtg/forest.svg',
    front:
      'https://cards.scryfall.io/png/front/e/d/ed22c591-19f4-4096-a08c-5523a26b307c.png?1738799053'
  },
  {
    name: 'Island',
    icon: '/mtg/island.svg',
    front:
      'https://cards.scryfall.io/png/front/9/3/93b0918a-398a-4c6d-a5a9-e35a999b24ae.png?1594958716'
  },
  {
    name: 'Swamp',
    icon: '/mtg/swamp.svg',
    front:
      'https://cards.scryfall.io/png/front/a/2/a22f49c5-1dcd-453c-b169-0b2519c44d0c.png?1695483859'
  },
  {
    name: 'Mountain',
    icon: '/mtg/mountain.svg',
    front:
      'https://cards.scryfall.io/png/front/8/a/8a05eb4e-dbea-4d41-939f-b9d92b56f56a.png?1605219735'
  },
  {
    name: 'Plains',
    icon: '/mtg/plains.svg',
    front:
      'https://cards.scryfall.io/png/front/5/d/5d918248-85ff-4fea-ac91-aa5466dd2829.png?1681845990'
  },
  {
    name: 'Wastes',
    icon: '/mtg/wastes.svg',
    front:
      'https://cards.scryfall.io/png/front/7/0/7019912c-bd9b-4b96-9388-400794909aa1.png?1562917413'
  }
]

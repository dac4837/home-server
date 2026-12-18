import { CUSTOM_CARD_ART, cardImagePath } from '@home/shared'
import type { CardFace } from '../deck/model.ts'

// Basic lands for the "Add Card" quick picks, in the preferred printings decks use (icons live in
// public/mtg).
const NAMES = ['Forest', 'Island', 'Swamp', 'Mountain', 'Plains', 'Wastes']

export const BASIC_LANDS: readonly (CardFace & { icon: string })[] = NAMES.map((name) => ({
  name,
  icon: `/mtg/${name.toLowerCase()}.svg`,
  front: cardImagePath(CUSTOM_CARD_ART[name]!, 'front', name)
}))

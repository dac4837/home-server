import {
  isTokenOrEmblem,
  type CardMetadata,
  type ScryfallCard,
  type ScryfallRelatedCard
} from '@home/shared'
import { toCardMetadata } from '../src/services/cardMetadata.ts'

/** Shape of card-index.json: card name -> the printing decks use (images served by this server). */
export type CardIndex = Record<string, CardMetadata>

export interface CardIndexResult {
  index: CardIndex
  /** Every printing the index uses, tokens included: the images worth uploading ahead of time. */
  printings: ScryfallCard[]
}

export function shouldSkipCard(card: ScryfallCard): boolean {
  return (
    !card.type_line ||
    !card.image_status ||
    card.image_status === 'missing' ||
    isTokenOrEmblem(card.type_line) ||
    card.layout === 'art_series' ||
    card.set_type === 'minigame'
  )
}

/**
 * Builds the name -> card index from Scryfall bulk data. Each name uses its last printing in the
 * bulk data. The preferred printings in `customArt` (name -> Scryfall id) are swapped in when
 * decks are built (`withCustomArt`), so here they are only added to `printings` for uploading; a
 * custom name or id that isn't found throws, so typos are caught. Tokens are looked up in the bulk data first and only
 * fetched individually (via `fetchToken`) when missing.
 */
export async function buildCardIndex(
  cards: ScryfallCard[],
  fetchToken: (part: ScryfallRelatedCard) => Promise<ScryfallCard | null>,
  customArt: Record<string, string> = {}
): Promise<CardIndexResult> {
  const cardsById = new Map<string, ScryfallCard | null>(cards.map((card) => [card.id, card]))
  const printings = new Map<string, ScryfallCard>()
  const resolveToken = async (part: ScryfallRelatedCard) => {
    if (!cardsById.has(part.id)) cardsById.set(part.id, await fetchToken(part))
    const token = cardsById.get(part.id) ?? null
    if (token) printings.set(token.id, token)
    return token
  }

  const chosen = new Map<string, ScryfallCard>()
  for (const card of cards) {
    if (!shouldSkipCard(card)) chosen.set(card.name, card)
  }
  for (const [name, id] of Object.entries(customArt)) {
    const card = cardsById.get(id)
    if (!chosen.has(name) || !card) throw new Error(`Custom art for "${name}" (${id}) not found.`)
    printings.set(card.id, card)
  }

  const index: CardIndex = {}
  for (const [name, card] of chosen) {
    const metadata = await toCardMetadata(card, resolveToken)
    if (!metadata) continue
    index[name] = metadata
    printings.set(card.id, card)
  }
  // let "Front // Back" cards be found by either face name, unless another card has that name
  for (const name of chosen.keys()) {
    const metadata = index[name]
    if (!metadata || !name.includes(' // ')) continue
    for (const faceName of name.split(' // ')) index[faceName] ??= metadata
  }
  return { index, printings: [...printings.values()] }
}

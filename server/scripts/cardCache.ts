import {
  isTokenOrEmblem,
  type CardMetadata,
  type ScryfallCard,
  type ScryfallRelatedCard
} from '@home/shared'
import { toCardMetadata } from '../src/services/cardMetadata.ts'

/** Shape of card-cache.json (keyed by card name). */
export type CardCache = Record<string, CardMetadata>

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
 * Builds the name -> metadata cache from Scryfall bulk data. Tokens are looked up in the bulk
 * data first and only fetched individually (via `fetchToken`) when missing.
 */
export async function buildCardCache(
  cards: ScryfallCard[],
  fetchToken: (part: ScryfallRelatedCard) => Promise<ScryfallCard | null>
): Promise<CardCache> {
  const cardsById = new Map<string, ScryfallCard | null>(cards.map((card) => [card.id, card]))
  const resolveToken = async (part: ScryfallRelatedCard) => {
    if (!cardsById.has(part.id)) cardsById.set(part.id, await fetchToken(part))
    return cardsById.get(part.id) ?? null
  }

  const cache: CardCache = {}
  for (const card of cards) {
    if (shouldSkipCard(card)) continue
    const metadata = await toCardMetadata(card, resolveToken)
    if (!metadata) continue

    cache[card.name] = metadata
    // let "Front // Back" cards be found by either face name
    if (card.name.includes(' // ')) {
      for (const faceName of card.name.split(' // ')) cache[faceName] ??= metadata
    }
  }
  return cache
}

/** Overrides default art; throws if a custom card is missing so typos are caught. */
export function applyCustomArt(cache: CardCache, customArt: Record<string, string>): void {
  for (const [name, front] of Object.entries(customArt)) {
    const card = cache[name]
    if (!card) throw new Error(`Card "${name}" not found in cache.`)
    card.front = front
  }
}

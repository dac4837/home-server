import {
  getCardImages,
  getTokenParts,
  type CardMetadata,
  type ScryfallCard,
  type ScryfallRelatedCard,
  type Token
} from '@home/shared'

export type TokenResolver = (part: ScryfallRelatedCard) => Promise<ScryfallCard | null>

/** Shape stored in card-cache.json (keyed by card name). */
export interface CachedCard extends CardMetadata {
  oracle_id?: string
}

export function toToken(card: ScryfallCard): Token | null {
  const images = getCardImages(card)
  return images ? { name: card.name, ...images } : null
}

/** Converts a Scryfall card into the metadata we store and return, resolving related tokens. */
export async function toCardMetadata(
  card: ScryfallCard,
  resolveToken: TokenResolver
): Promise<CachedCard | null> {
  const images = getCardImages(card)
  if (!images) return null

  const metadata: CachedCard = { name: card.name, ...images }
  if (card.oracle_id) metadata.oracle_id = card.oracle_id

  const tokenParts = getTokenParts(card)
  if (tokenParts.length) {
    const tokens: Token[] = []
    for (const part of tokenParts) {
      const tokenCard = await resolveToken(part)
      const token = tokenCard && toToken(tokenCard)
      if (token) tokens.push(token)
    }
    metadata.tokens = tokens
  }

  return metadata
}

import {
  getCardImages,
  getTokenParts,
  type CardMetadata,
  type ScryfallCard,
  type ScryfallRelatedCard,
  type Token
} from '@home/shared'

export type TokenResolver = (part: ScryfallRelatedCard) => Promise<ScryfallCard | null>

export function toToken(card: ScryfallCard): Token | null {
  const images = getCardImages(card)
  return images ? { name: card.name, ...images } : null
}

/** Converts a Scryfall card into the metadata we store and return, resolving related tokens. */
export async function toCardMetadata(
  card: ScryfallCard,
  resolveToken: TokenResolver
): Promise<CardMetadata | null> {
  const images = getCardImages(card)
  if (!images) return null

  const metadata: CardMetadata = { name: card.name, ...images }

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

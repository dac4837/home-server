import {
  CUSTOM_CARD_ART,
  cardImagePath,
  getTokenParts,
  hostedCardImages,
  type CardMetadata,
  type ScryfallCard,
  type ScryfallRelatedCard,
  type Token
} from '@home/shared'

export type TokenResolver = (part: ScryfallRelatedCard) => Promise<ScryfallCard | null>

export function toToken(card: ScryfallCard): Token | null {
  const images = hostedCardImages(card)
  return images ? { name: card.name, ...images } : null
}

/** Swaps in the preferred printing from `CUSTOM_CARD_ART`, if the card has one (tokens are kept). */
export function withCustomArt(
  card: CardMetadata,
  customArt: Record<string, string> = CUSTOM_CARD_ART
): CardMetadata {
  const id = customArt[card.name]
  if (!id) return card
  if (!card.back) return { ...card, front: cardImagePath(id, 'front', card.name) }
  const [frontName = card.name, backName = card.name] = card.name.split(' // ')
  return {
    ...card,
    front: cardImagePath(id, 'front', frontName),
    back: cardImagePath(id, 'back', backName)
  }
}

/**
 * Converts a Scryfall card into the metadata we store and return (with images served by this
 * server), resolving related tokens.
 */
export async function toCardMetadata(
  card: ScryfallCard,
  resolveToken: TokenResolver
): Promise<CardMetadata | null> {
  const images = hostedCardImages(card)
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

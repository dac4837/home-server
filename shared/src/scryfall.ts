import type { CardImages } from './api.ts'

// Subset of the Scryfall card object we rely on: https://scryfall.com/docs/api/cards

export type ImageSize = 'small' | 'normal' | 'large' | 'png'

export type ImageUris = Partial<Record<ImageSize, string>>

export interface ScryfallCardFace {
  name: string
  image_uris?: ImageUris
}

export interface ScryfallRelatedCard {
  id: string
  name: string
  type_line: string
  uri: string
}

export interface ScryfallCard {
  id: string
  oracle_id?: string
  name: string
  layout?: string
  type_line?: string
  set_type?: string
  image_status?: string
  image_uris?: ImageUris
  card_faces?: ScryfallCardFace[]
  all_parts?: ScryfallRelatedCard[]
}

/**
 * Front/back image URLs for a card. Double-faced cards keep their images on `card_faces`;
 * everything else (including split/adventure cards that have faces but one image) uses `image_uris`.
 */
export function getCardImages(card: ScryfallCard, size: ImageSize = 'large'): CardImages | null {
  const [frontFace, backFace] = card.card_faces ?? []
  const faceFront = frontFace?.image_uris?.[size]
  const faceBack = backFace?.image_uris?.[size]
  if (faceFront && faceBack) {
    return { front: faceFront, back: faceBack }
  }

  const front = card.image_uris?.[size]
  return front ? { front } : null
}

export function isTokenOrEmblem(typeLine: string | undefined): boolean {
  return Boolean(typeLine && (typeLine.startsWith('Token') || typeLine.startsWith('Emblem')))
}

export function getTokenParts(card: ScryfallCard): ScryfallRelatedCard[] {
  return (card.all_parts ?? []).filter((part) => isTokenOrEmblem(part.type_line))
}

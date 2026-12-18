import type { CardImages } from './api.ts'

// Subset of the Scryfall card object we rely on: https://scryfall.com/docs/api/cards

export type ImageSize = 'small' | 'normal' | 'large' | 'png'

export type ImageUris = Partial<Record<ImageSize, string>>

export type CardSide = 'front' | 'back'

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
export function getCardImages(card: ScryfallCard, size: ImageSize = 'normal'): CardImages | null {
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

const SCRYFALL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export const isScryfallId = (id: string) => SCRYFALL_ID.test(id)

// e.g. https://cards.scryfall.io/large/front/f/9/f9b2ff2a-6dfe-4635-8da2-22d525e82b94.jpg?1783946552
// (older exports used other scryfall.com hosts and folders, but the end of the path is the same)
const SCRYFALL_IMAGE_URL =
  /^https?:\/\/(?:[\w-]+\.)*scryfall\.(?:io|com)\/(?:[^?#]*\/)?(front|back)\/[0-9a-f]\/[0-9a-f]\/([0-9a-f-]{36})\.\w+(?:[?#].*)?$/

/** The card id and side of a Scryfall image URL of any size, or null for other URLs. */
export function parseScryfallImageUrl(url: string): { id: string; side: CardSide } | null {
  const [, side, id] = SCRYFALL_IMAGE_URL.exec(url.trim()) ?? []
  return side && id && isScryfallId(id) ? { id, side: side as CardSide } : null
}

/** Where this server serves card images (see server/src/routes/cardImages.ts). */
export const CARD_IMAGE_PATH = '/magic'

/** "Kodama's Reach" -> "kodamas-reach" */
export const nameSlug = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

/**
 * Path of a card image served by this server: `/magic/<id>?name=shock`, with `/back` before the
 * query for the back face. The name is only there for people reading the URL; the server
 * ignores it.
 */
export function cardImagePath(id: string, side: CardSide, name: string): string {
  const slug = nameSlug(name)
  return `${CARD_IMAGE_PATH}/${id}${side === 'back' ? '/back' : ''}${slug ? `?name=${slug}` : ''}`
}

/**
 * This server's image paths for a card, named after each face. Tabletop Simulator can't load
 * Scryfall's images, so decks use these.
 */
export function hostedCardImages(card: ScryfallCard): CardImages | null {
  const images = getCardImages(card)
  if (!images) return null
  const [frontFace, backFace] = card.card_faces ?? []
  if (!images.back) return { front: cardImagePath(card.id, 'front', card.name) }
  return {
    front: cardImagePath(card.id, 'front', frontFace?.name ?? card.name),
    back: cardImagePath(card.id, 'back', backFace?.name ?? card.name)
  }
}

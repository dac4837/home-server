import { getCardImages, type CardSide, type ScryfallCard } from '@home/shared'
import { settings } from '../config.ts'
import {
  scryfall as defaultScryfall,
  SCRYFALL_HEADERS,
  type ScryfallClient
} from '../lib/scryfallClient.ts'
import type { ObjectStore } from './objectStore.ts'

const SCRYFALL_CARD_URL = 'https://api.scryfall.com/cards/'

/** Every card image key starts with this (Scryfall's "normal" size, always a JPEG). */
export const CARD_IMAGE_PREFIX = 'normal/'
export const CARD_IMAGE_TYPE = 'image/jpeg'

export const cardImageKey = (id: string, side: CardSide) => `${CARD_IMAGE_PREFIX}${side}/${id}.jpg`

/** Downloads a card image from Scryfall's image server (which has no rate limit). */
export async function downloadScryfallImage(
  url: string,
  fetchFn: typeof fetch = fetch
): Promise<Uint8Array> {
  const response = await fetchFn(url, { headers: { 'User-Agent': SCRYFALL_HEADERS['User-Agent'] } })
  if (!response.ok) throw new Error(`Image download failed (${response.status}): ${url}`)
  return new Uint8Array(await response.arrayBuffer())
}

export interface CardImageStore {
  /**
   * A short-lived link to a card image, copying it from Scryfall first if the bucket doesn't
   * have it yet. Null if Scryfall has no such card or side.
   */
  linkFor(id: string, side: CardSide): Promise<string | null>
}

export interface CardImageStoreOptions {
  bucket: ObjectStore
  scryfall?: ScryfallClient
  fetch?: typeof fetch
}

/**
 * Card images kept in our own bucket, because Scryfall doesn't serve Tabletop Simulator.
 * `npm run sync-cards` uploads most of them ahead of time; the rest are copied the first time
 * they are asked for.
 */
export function createCardImageStore({
  bucket,
  scryfall = defaultScryfall,
  fetch: fetchFn = fetch
}: CardImageStoreOptions): CardImageStore {
  // keys known to be in the bucket (or on their way), so most requests skip the bucket check
  const stored = new Map<string, Promise<boolean>>()

  async function copyFromScryfall(id: string, side: CardSide, key: string): Promise<boolean> {
    if (await bucket.has(key)) return true
    const card = await scryfall.getJson<ScryfallCard>(SCRYFALL_CARD_URL + id)
    const url = card && getCardImages(card)?.[side]
    if (!url) return false
    await bucket.put(key, await downloadScryfallImage(url, fetchFn), CARD_IMAGE_TYPE)
    return true
  }

  return {
    async linkFor(id, side) {
      const key = cardImageKey(id, side)
      let found = stored.get(key)
      if (!found) {
        found = copyFromScryfall(id, side, key)
        stored.set(key, found)
        // only remember successes, so failures are retried and unknown ids don't pile up
        const forget = () => stored.delete(key)
        found.then((ok) => ok || forget(), forget)
      }
      return (await found) ? bucket.signedUrl(key, settings.cardImages.linkTtlSeconds) : null
    }
  }
}

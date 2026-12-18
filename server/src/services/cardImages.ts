import { getCardImages, isScryfallId, type CardSide, type ScryfallCard } from '@home/shared'
import { settings } from '../config.ts'
import {
  scryfall as defaultScryfall,
  downloadScryfallImage,
  type ScryfallClient
} from '../lib/scryfallClient.ts'
import type { ObjectStore } from './objectStore.ts'

const SCRYFALL_CARD_URL = 'https://api.scryfall.com/cards/'

/** Every card image key starts with this (Scryfall's "normal" size, always a JPEG). */
export const CARD_IMAGE_PREFIX = 'normal/'
/**
 * Images copied while Scryfall only had a low-resolution scan live under this prefix, so
 * `npm run sync-cards` can find them and replace them once a better scan exists.
 */
export const LOW_RES_PREFIX = 'lowres/'
export const CARD_IMAGE_TYPE = 'image/jpeg'

/** `normal/front/<id>.jpg`, or `lowres/normal/front/<id>.jpg` for a low-resolution scan. */
export const cardImageKey = (id: string, side: CardSide, lowRes = false) =>
  `${lowRes ? LOW_RES_PREFIX : ''}${CARD_IMAGE_PREFIX}${side}/${id}.jpg`

/** The card id and side in a card image key (high or low resolution), or null. */
export function parseCardImageKey(key: string): { id: string; side: CardSide } | null {
  const [, side, id] = /^(?:lowres\/)?normal\/(front|back)\/([^/]+)\.jpg$/.exec(key) ?? []
  return side && id && isScryfallId(id) ? { id, side: side as CardSide } : null
}

/** Scryfall's best scans; others (e.g. newly announced cards) are replaced once these exist. */
export const isHighResScan = (card: ScryfallCard) => card.image_status === 'highres_scan'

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
 * they are asked for. A low-resolution copy is only used until the high-resolution one exists.
 */
export function createCardImageStore({
  bucket,
  scryfall = defaultScryfall,
  fetch: fetchFn = fetch
}: CardImageStoreOptions): CardImageStore {
  // high-resolution keys known to be in the bucket, so most requests skip the bucket check
  const stored = new Set<string>()

  /** The key of the best copy of an image, copying it from Scryfall if there is none yet. */
  async function findOrCopy(id: string, side: CardSide): Promise<string | null> {
    const key = cardImageKey(id, side)
    if (stored.has(key) || (await bucket.has(key))) {
      stored.add(key)
      return key
    }
    const lowResKey = cardImageKey(id, side, true)
    if (await bucket.has(lowResKey)) return lowResKey

    const card = await scryfall.getJson<ScryfallCard>(SCRYFALL_CARD_URL + id)
    const url = card && getCardImages(card)?.[side]
    if (!url) return null
    const target = isHighResScan(card) ? key : lowResKey
    await bucket.put(target, await downloadScryfallImage(url, fetchFn), CARD_IMAGE_TYPE)
    if (target === key) stored.add(key)
    return target
  }

  return {
    async linkFor(id, side) {
      const key = await findOrCopy(id, side)
      return key && bucket.signedUrl(key, settings.cardImages.linkTtlSeconds)
    }
  }
}

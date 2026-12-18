import { getCardImages, type ScryfallCard } from '@home/shared'
import { CARD_IMAGE_TYPE, cardImageKey } from '../src/services/cardImages.ts'
import type { ObjectStore } from '../src/services/objectStore.ts'

export interface ImageUpload {
  key: string
  url: string
}

/**
 * The images of `printings` that aren't in the bucket yet. Low-resolution scans (common for
 * newly announced cards) are left for a later run, once Scryfall has a better one.
 */
export function imagesToUpload(printings: ScryfallCard[], existing: Set<string>): ImageUpload[] {
  const uploads: ImageUpload[] = []
  for (const card of printings) {
    if (card.image_status !== 'highres_scan') continue
    const images = getCardImages(card)
    for (const side of ['front', 'back'] as const) {
      const url = images?.[side]
      const key = cardImageKey(card.id, side)
      if (url && !existing.has(key)) uploads.push({ key, url })
    }
  }
  return uploads
}

/**
 * Copies images into the bucket a few at a time. A failed image is logged and skipped (the next
 * run, or the first request for it, tries again).
 */
export async function uploadImages(
  uploads: ImageUpload[],
  bucket: ObjectStore,
  download: (url: string) => Promise<Uint8Array>,
  concurrency = 4
): Promise<{ uploaded: number; failed: number }> {
  const queue = [...uploads]
  let uploaded = 0
  let failed = 0

  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      try {
        await bucket.put(next.key, await download(next.url), CARD_IMAGE_TYPE)
        if (++uploaded % 1000 === 0) console.log(`Uploaded ${uploaded} of ${uploads.length}`)
      } catch (err) {
        failed++
        console.error(`Failed to upload ${next.key}:`, err)
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  return { uploaded, failed }
}

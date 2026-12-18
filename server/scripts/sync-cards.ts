// Rebuilds card-index.json from Scryfall bulk data and uploads the card images R2 doesn't have
// yet. Run periodically via cron: `npm run sync-cards`.
import fs from 'node:fs/promises'
import path from 'node:path'
import readline from 'node:readline'
import { Readable } from 'node:stream'
import { createGunzip } from 'node:zlib'
import { CUSTOM_CARD_ART, type ScryfallCard } from '@home/shared'
import { loadMagicBucketConfig, resolveDataPaths } from '../src/config.ts'
import { downloadScryfallImage, scryfall, SCRYFALL_HEADERS } from '../src/lib/scryfallClient.ts'
import { CARD_IMAGE_PREFIX, LOW_RES_PREFIX } from '../src/services/cardImages.ts'
import { createR2ObjectStore } from '../src/services/objectStore.ts'
import { imagesToUpload, lowResReplacements, uploadImages } from './cardImageUpload.ts'
import { buildCardIndex } from './cardIndex.ts'

const BULK_DATA_URL = 'https://api.scryfall.com/bulk-data'
const BULK_TYPE = 'default_cards'

interface BulkDataList {
  data: { type: string; jsonl_download_uri: string | null }[]
}

/** Downloads the gzipped JSON Lines file (one card per line), parsing it as it decompresses. */
async function downloadBulkCards(): Promise<ScryfallCard[]> {
  const bulk = await scryfall.getJson<BulkDataList>(BULK_DATA_URL)
  const uri = bulk?.data.find((entry) => entry.type === BULK_TYPE)?.jsonl_download_uri
  if (!uri) throw new Error(`Bulk data "${BULK_TYPE}" not found`)

  console.log('Downloading cards from', uri)
  const response = await fetch(uri, { headers: SCRYFALL_HEADERS })
  if (!response.ok || !response.body) {
    throw new Error(`Bulk card download failed (${response.status})`)
  }

  const lines = readline.createInterface({
    input: Readable.fromWeb(response.body).pipe(createGunzip()),
    crlfDelay: Infinity
  })
  const cards: ScryfallCard[] = []
  for await (const line of lines) {
    if (line.trim()) cards.push(JSON.parse(line) as ScryfallCard)
  }
  console.log(cards.length, 'cards downloaded')
  return cards
}

const { cardIndex } = resolveDataPaths()
const cards = await downloadBulkCards()
const { index, printings } = await buildCardIndex(
  cards,
  (part) => scryfall.getJson<ScryfallCard>(part.uri),
  CUSTOM_CARD_ART
)

await fs.mkdir(path.dirname(cardIndex), { recursive: true })
const tempFile = `${cardIndex}.tmp`
await fs.writeFile(tempFile, JSON.stringify(index))
await fs.rename(tempFile, cardIndex)
console.log(`Saved ${Object.keys(index).length} cards to ${cardIndex}`)

const bucketConfig = loadMagicBucketConfig()
if (!bucketConfig) {
  console.warn('R2_MAGIC_BUCKET not set; skipping the image upload')
} else {
  const bucket = createR2ObjectStore(bucketConfig)
  const existing = new Set(await bucket.listKeys(CARD_IMAGE_PREFIX))
  const replacements = lowResReplacements(
    await bucket.listKeys(LOW_RES_PREFIX),
    new Map(cards.map((card) => [card.id, card]))
  )
  // a replacement already uploads its image, so it isn't uploaded twice
  const planned = new Set([...existing, ...replacements.map((upload) => upload.key)])
  const uploads = [...replacements, ...imagesToUpload(printings, planned)]
  console.log(
    `${existing.size} images already in ${bucketConfig.bucket}; uploading ${uploads.length}` +
      ` (${replacements.length} replacing low-resolution copies)`
  )

  const { uploaded, failed } = await uploadImages(uploads, bucket, (url) =>
    downloadScryfallImage(url)
  )
  console.log(`Uploaded ${uploaded} images${failed ? `; ${failed} failed` : ''}`)
  if (failed) process.exitCode = 1
}

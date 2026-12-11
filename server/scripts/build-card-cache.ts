// Rebuilds card-cache.json from Scryfall bulk data. Run periodically via cron: `npm run build-cache`.
import fs from 'node:fs/promises'
import path from 'node:path'
import readline from 'node:readline'
import { Readable } from 'node:stream'
import { createGunzip } from 'node:zlib'
import type { ScryfallCard } from '@home/shared'
import { resolveDataPaths } from '../src/config.ts'
import { getScryfallJson, SCRYFALL_HEADERS } from '../src/lib/scryfallClient.ts'
import { applyCustomArt, buildCardCache } from './cardCache.ts'
import { CUSTOM_CARD_ART } from './customCardArt.ts'

const BULK_DATA_URL = 'https://api.scryfall.com/bulk-data'
const BULK_TYPE = 'default_cards'
const RATE_LIMIT_DELAY_MS = 250

interface BulkDataList {
  data: { type: string; jsonl_download_uri: string | null }[]
}

/** Downloads the gzipped JSON Lines file (one card per line) and parses it as it is decompressed. */
async function downloadBulkCards(): Promise<ScryfallCard[]> {
  const bulk = await getScryfallJson<BulkDataList>(BULK_DATA_URL)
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

async function fetchTokenSlowly(part: { uri: string }): Promise<ScryfallCard | null> {
  await new Promise((resolve) => setTimeout(resolve, RATE_LIMIT_DELAY_MS))
  return getScryfallJson<ScryfallCard>(part.uri)
}

const { cardCache } = resolveDataPaths()
const cache = await buildCardCache(await downloadBulkCards(), fetchTokenSlowly)
applyCustomArt(cache, CUSTOM_CARD_ART)

await fs.mkdir(path.dirname(cardCache), { recursive: true })
const tempFile = `${cardCache}.tmp`
await fs.writeFile(tempFile, JSON.stringify(cache))
await fs.rename(tempFile, cardCache)
console.log(`Saved ${Object.keys(cache).length} cards to ${cardCache}`)

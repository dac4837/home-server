// Rebuilds card-cache.json from Scryfall bulk data. Run periodically via cron: `npm run build-cache`.
import fs from 'node:fs/promises'
import path from 'node:path'
import type { ScryfallCard } from '@home/shared'
import { resolveDataPaths } from '../src/config.ts'
import { getScryfallJson } from '../src/lib/scryfallClient.ts'
import { applyCustomArt, buildCardCache } from './cardCache.ts'
import { CUSTOM_CARD_ART } from './customCardArt.ts'

const BULK_DATA_URL = 'https://api.scryfall.com/bulk-data'
const BULK_TYPE = 'default_cards'
const RATE_LIMIT_DELAY_MS = 250

interface BulkDataList {
  data: { type: string; download_uri: string }[]
}

async function downloadBulkCards(): Promise<ScryfallCard[]> {
  const bulk = await getScryfallJson<BulkDataList>(BULK_DATA_URL)
  const uri = bulk?.data.find((entry) => entry.type === BULK_TYPE)?.download_uri
  if (!uri) throw new Error(`Bulk data "${BULK_TYPE}" not found`)

  console.log('Downloading cards from', uri)
  const cards = await getScryfallJson<ScryfallCard[]>(uri)
  if (!cards) throw new Error('Bulk card download failed')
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

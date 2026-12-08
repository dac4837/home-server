import fs from 'node:fs/promises'
import type { CardMetadata, ScryfallCard } from '@home/shared'
import { isNotFound } from '../lib/jsonFile.ts'
import { getScryfallJson } from '../lib/scryfallClient.ts'
import { toCardMetadata, type CachedCard } from './cardMetadata.ts'

const SCRYFALL_NAMED_URL = 'https://api.scryfall.com/cards/named?fuzzy='

export interface CardCatalog {
  /** Card images (and tokens) by name, or null if no card matches. */
  lookup(name: string): Promise<CardMetadata | null>
}

export interface CardCatalogOptions {
  cacheFile: string
  fetchJson?: <T>(url: string) => Promise<T | null>
}

type CacheIndex = Map<string, CachedCard>

/**
 * Looks cards up in the local Scryfall cache (built by `npm run build-cache`) and falls back to
 * Scryfall's fuzzy name search. The cache is reloaded when the file changes on disk.
 */
export function createCardCatalog({
  cacheFile,
  fetchJson = getScryfallJson
}: CardCatalogOptions): CardCatalog {
  let index: CacheIndex = new Map()
  let loadedMtime = -1

  async function refreshCache(): Promise<void> {
    let mtime: number
    try {
      mtime = (await fs.stat(cacheFile)).mtimeMs
    } catch (err) {
      if (isNotFound(err)) return
      throw err
    }
    if (mtime === loadedMtime) return

    const cache = JSON.parse(await fs.readFile(cacheFile, 'utf8')) as Record<string, CachedCard>
    index = new Map(Object.entries(cache).map(([name, card]) => [name.toLowerCase(), card]))
    loadedMtime = mtime
  }

  async function fetchFromScryfall(name: string): Promise<CardMetadata | null> {
    const card = await fetchJson<ScryfallCard>(SCRYFALL_NAMED_URL + encodeURIComponent(name))
    return card && toCardMetadata(card, (part) => fetchJson<ScryfallCard>(part.uri))
  }

  return {
    async lookup(name) {
      await refreshCache()
      const cached = index.get(name.trim().toLowerCase())
      if (cached) {
        const { oracle_id: _oracleId, ...metadata } = cached
        return metadata
      }
      return fetchFromScryfall(name)
    }
  }
}

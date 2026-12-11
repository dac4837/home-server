import fs from 'node:fs/promises'
import { getTokenParts, type CardMetadata, type ScryfallCard } from '@home/shared'
import { isNotFound } from '../lib/jsonFile.ts'
import { getScryfallJson, postScryfallJson } from '../lib/scryfallClient.ts'
import { toCardMetadata, type CachedCard, type TokenResolver } from './cardMetadata.ts'

const SCRYFALL_NAMED_URL = 'https://api.scryfall.com/cards/named?fuzzy='
const SCRYFALL_COLLECTION_URL = 'https://api.scryfall.com/cards/collection'
/** Most identifiers Scryfall accepts in one /cards/collection request. */
const COLLECTION_BATCH_SIZE = 75

export interface CardCatalog {
  /** Card images (and tokens) for each name, in order; null where no card matches. */
  lookupAll(names: string[]): Promise<(CardMetadata | null)[]>
}

export interface CardCatalogOptions {
  cacheFile: string
  fetchJson?: <T>(url: string) => Promise<T | null>
  postJson?: <T>(url: string, body: unknown) => Promise<T | null>
}

type CacheIndex = Map<string, CachedCard>

type Identifier = { name: string } | { id: string }

const normalize = (name: string) => name.trim().toLowerCase()

/** The names a Scryfall card answers to: its full name and, for "Front // Back", each face. */
function cardNames(card: ScryfallCard): string[] {
  return [card.name, ...card.name.split(' // ')].map(normalize)
}

/**
 * Looks cards up in the local Scryfall cache (built by `npm run build-cache`). Names that
 * aren't cached are looked up together in as few Scryfall requests as possible, because a deck
 * of new cards would otherwise be dozens of requests in a row. The cache is reloaded when the
 * file changes on disk.
 */
export function createCardCatalog({
  cacheFile,
  fetchJson = getScryfallJson,
  postJson = postScryfallJson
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

  /** Cards for exact names or ids; identifiers Scryfall doesn't know are left out. */
  async function fetchCollection(identifiers: Identifier[]): Promise<ScryfallCard[]> {
    const cards: ScryfallCard[] = []
    for (let start = 0; start < identifiers.length; start += COLLECTION_BATCH_SIZE) {
      const batch = identifiers.slice(start, start + COLLECTION_BATCH_SIZE)
      const response = await postJson<{ data?: ScryfallCard[] }>(SCRYFALL_COLLECTION_URL, {
        identifiers: batch
      })
      cards.push(...(response?.data ?? []))
    }
    return cards
  }

  /** Token cards for all of `cards`, fetched together by id. */
  async function fetchTokenCards(cards: ScryfallCard[]): Promise<Map<string, ScryfallCard>> {
    const ids = new Set(cards.flatMap((card) => getTokenParts(card).map((part) => part.id)))
    const tokens = await fetchCollection([...ids].map((id) => ({ id })))
    return new Map(tokens.map((token) => [token.id, token]))
  }

  async function fetchFromScryfall(names: string[]): Promise<Map<string, CardMetadata | null>> {
    const found = await fetchCollection(names.map((name) => ({ name })))

    // full names win over face names (a face can share its name with another card)
    const byName = new Map<string, ScryfallCard>()
    for (const card of found) byName.set(normalize(card.name), card)
    for (const card of found) {
      for (const name of cardNames(card)) if (!byName.has(name)) byName.set(name, card)
    }

    const tokenCards = await fetchTokenCards(found)
    const resolveToken: TokenResolver = async (part) =>
      tokenCards.get(part.id) ?? fetchJson<ScryfallCard>(part.uri)

    const results = new Map<string, CardMetadata | null>()
    for (const name of names) {
      // Not an exact name (a typo, say): let Scryfall's fuzzy search have a go.
      const card =
        byName.get(normalize(name)) ??
        (await fetchJson<ScryfallCard>(SCRYFALL_NAMED_URL + encodeURIComponent(name)))
      results.set(normalize(name), card && (await toCardMetadata(card, resolveToken)))
    }
    return results
  }

  return {
    async lookupAll(names) {
      await refreshCache()

      const results: (CardMetadata | null)[] = names.map(() => null)
      const uncached = new Map<string, { name: string; positions: number[] }>()
      names.forEach((name, position) => {
        const key = normalize(name)
        const cached = index.get(key)
        if (cached) {
          const { oracle_id: _oracleId, ...metadata } = cached
          results[position] = metadata
          return
        }
        const entry = uncached.get(key) ?? { name: name.trim(), positions: [] }
        entry.positions.push(position)
        uncached.set(key, entry)
      })

      if (uncached.size) {
        const fetched = await fetchFromScryfall([...uncached.values()].map((entry) => entry.name))
        for (const [key, { positions }] of uncached) {
          for (const position of positions) results[position] = fetched.get(key) ?? null
        }
      }
      return results
    }
  }
}

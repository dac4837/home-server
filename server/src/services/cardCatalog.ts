import fs from 'node:fs/promises'
import { faceNames, getTokenParts, type CardMetadata, type ScryfallCard } from '@home/shared'
import { isNotFound } from '../lib/jsonFile.ts'
import { scryfall as defaultScryfall, type ScryfallClient } from '../lib/scryfallClient.ts'
import { toCardMetadata, withCustomArt, type TokenResolver } from './cardMetadata.ts'

const SCRYFALL_NAMED_URL = 'https://api.scryfall.com/cards/named?fuzzy='
const SCRYFALL_COLLECTION_URL = 'https://api.scryfall.com/cards/collection'
/** Most identifiers Scryfall accepts in one /cards/collection request. */
const COLLECTION_BATCH_SIZE = 75

export interface CardCatalog {
  /**
   * Card images (and tokens) keyed by the names as given, using preferred printings from
   * `CUSTOM_CARD_ART`; names with no match are left out.
   */
  lookupAll(names: string[]): Promise<Map<string, CardMetadata>>
}

export interface CardCatalogOptions {
  indexFile: string
  scryfall?: ScryfallClient
}

type Identifier = { name: string } | { id: string }

const normalize = (name: string) => name.trim().toLowerCase()

/**
 * Looks cards up in the local card index (built by `npm run sync-cards`). Names that aren't
 * in it are looked up together in as few Scryfall requests as possible, because a deck of new
 * cards would otherwise be dozens of requests in a row. The index is reloaded when the file
 * changes on disk.
 */
export function createCardCatalog({
  indexFile,
  scryfall = defaultScryfall
}: CardCatalogOptions): CardCatalog {
  let index = new Map<string, CardMetadata>()
  let loadedMtime = -1

  async function refreshIndex(): Promise<void> {
    let mtime: number
    try {
      mtime = (await fs.stat(indexFile)).mtimeMs
    } catch (err) {
      if (isNotFound(err)) return
      throw err
    }
    if (mtime === loadedMtime) return

    const file = JSON.parse(await fs.readFile(indexFile, 'utf8')) as Record<string, CardMetadata>
    index = new Map(Object.entries(file).map(([name, card]) => [normalize(name), card]))
    loadedMtime = mtime
  }

  /** Cards for exact names or ids; identifiers Scryfall doesn't know are left out. */
  async function fetchCollection(identifiers: Identifier[]): Promise<ScryfallCard[]> {
    const cards: ScryfallCard[] = []
    for (let start = 0; start < identifiers.length; start += COLLECTION_BATCH_SIZE) {
      const batch = identifiers.slice(start, start + COLLECTION_BATCH_SIZE)
      const response = await scryfall.postJson<{ data?: ScryfallCard[] }>(SCRYFALL_COLLECTION_URL, {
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

  async function fetchFromScryfall(names: string[]): Promise<Map<string, CardMetadata>> {
    const found = await fetchCollection(names.map((name) => ({ name })))

    // "Front // Back" cards answer to each face name too, but full names win (a face can share
    // its name with another card), as in the index built by scripts/cardIndex.ts
    const byName = new Map<string, ScryfallCard>()
    for (const card of found) {
      for (const face of faceNames(card.name)) byName.set(normalize(face), card)
    }
    for (const card of found) byName.set(normalize(card.name), card)

    const tokenCards = await fetchTokenCards(found)
    const resolveToken: TokenResolver = async (part) =>
      tokenCards.get(part.id) ?? scryfall.getJson<ScryfallCard>(part.uri)

    const results = new Map<string, CardMetadata>()
    for (const name of names) {
      // Not an exact name (a typo, say): let Scryfall's fuzzy search have a go.
      const card =
        byName.get(normalize(name)) ??
        (await scryfall.getJson<ScryfallCard>(SCRYFALL_NAMED_URL + encodeURIComponent(name)))
      const metadata = card && (await toCardMetadata(card, resolveToken))
      if (metadata) results.set(name, metadata)
    }
    return results
  }

  return {
    async lookupAll(names) {
      await refreshIndex()

      const found = new Map<string, CardMetadata>()
      const missing: string[] = []
      for (const name of new Set(names)) {
        const cached = index.get(normalize(name))
        if (cached) found.set(name, cached)
        else missing.push(name)
      }

      if (missing.length) {
        for (const [name, card] of await fetchFromScryfall(missing)) found.set(name, card)
      }
      // here rather than only in the index, so it holds before the first sync and for new cards
      return new Map([...found].map(([name, card]) => [name, withCustomArt(card)]))
    }
  }
}

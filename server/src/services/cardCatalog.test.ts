import fs from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ScryfallCard } from '@home/shared'
import type { ScryfallClient } from '../lib/scryfallClient.ts'
import { makeTempDir } from '../test-utils.ts'
import { createCardCatalog } from './cardCatalog.ts'

async function writeCache(dir: string, cache: object): Promise<string> {
  const file = path.join(dir, 'card-cache.json')
  await fs.writeFile(file, JSON.stringify(cache))
  return file
}

const missingCache = async () => path.join(await makeTempDir(), 'missing.json')

const scryfallCard = (name: string, extra: Partial<ScryfallCard> = {}): ScryfallCard => ({
  id: `id-${name}`,
  name,
  image_uris: { large: `${name}.jpg` },
  ...extra
})

interface CollectionBody {
  identifiers: ({ name: string } | { id: string })[]
}

/** A fake Scryfall client: /cards/collection answers from `cards`, GETs from `urls`. */
function fakeScryfall(cards: ScryfallCard[], urls: Record<string, ScryfallCard> = {}) {
  return {
    postJson: vi.fn(async (_url: string, body: unknown) => {
      const { identifiers } = body as CollectionBody
      const data = identifiers.flatMap((identifier) => {
        const match =
          'name' in identifier
            ? cards.find((card) => card.name.toLowerCase() === identifier.name.toLowerCase())
            : cards.find((card) => card.id === identifier.id)
        return match ? [match] : []
      })
      return { data }
    }),
    getJson: vi.fn(async (url: string) => urls[url] ?? null)
  }
}

// vi.fn() mocks lose the client's generic signatures, hence the cast
const createCatalog = (cacheFile: string, scryfall: ReturnType<typeof fakeScryfall>) =>
  createCardCatalog({ cacheFile, scryfall: scryfall as unknown as ScryfallClient })

describe('createCardCatalog', () => {
  it('serves cached cards case-insensitively without calling Scryfall', async () => {
    const cacheFile = await writeCache(await makeTempDir(), {
      'Sol Ring': { name: 'Sol Ring', front: 'sol.jpg' }
    })
    const scryfall = fakeScryfall([])

    const cards = await createCatalog(cacheFile, scryfall).lookupAll(['sol ring'])

    expect(cards.get('sol ring')).toEqual({ name: 'Sol Ring', front: 'sol.jpg' })
    expect(scryfall.postJson).not.toHaveBeenCalled()
    expect(scryfall.getJson).not.toHaveBeenCalled()
  })

  it('fetches every uncached card in one batch, keyed by the names as given', async () => {
    const cacheFile = await writeCache(await makeTempDir(), {
      Island: { name: 'Island', front: 'island.jpg' }
    })
    const scryfall = fakeScryfall([scryfallCard('Spot'), scryfallCard('Worf')])

    const cards = await createCatalog(cacheFile, scryfall).lookupAll([
      'Worf',
      'Island',
      'Spot',
      'Worf'
    ])

    expect([...cards].map(([name, card]) => [name, card.name])).toEqual([
      ['Island', 'Island'],
      ['Worf', 'Worf'],
      ['Spot', 'Spot']
    ])
    expect(scryfall.postJson).toHaveBeenCalledTimes(1)
    expect(scryfall.postJson.mock.calls[0]![1]).toEqual({
      identifiers: [{ name: 'Worf' }, { name: 'Spot' }]
    })
    expect(scryfall.getJson).not.toHaveBeenCalled()
  })

  it('splits more than 75 uncached names into several requests', async () => {
    const names = Array.from({ length: 80 }, (_, i) => `Card ${i}`)
    const scryfall = fakeScryfall(names.map((name) => scryfallCard(name)))

    const cards = await createCatalog(await missingCache(), scryfall).lookupAll(names)

    expect(cards.size).toBe(80)
    const sizes = scryfall.postJson.mock.calls.map(
      ([, body]) => (body as CollectionBody).identifiers.length
    )
    expect(sizes).toEqual([75, 5])
  })

  it('resolves tokens for all fetched cards in one extra batch', async () => {
    const treasure = scryfallCard('Treasure', { id: 'treasure' })
    const tokenPart = (uri: string) => ({
      id: 'treasure',
      name: 'Treasure',
      type_line: 'Token Artifact',
      uri
    })
    const scryfall = fakeScryfall([
      scryfallCard('Smothering Tithe', { all_parts: [tokenPart('token-uri')] }),
      scryfallCard('Pirate Hat', { all_parts: [tokenPart('token-uri')] }),
      treasure
    ])

    const cards = await createCatalog(await missingCache(), scryfall).lookupAll([
      'Smothering Tithe',
      'Pirate Hat'
    ])

    const token = { name: 'Treasure', front: 'Treasure.jpg' }
    expect(cards).toEqual(
      new Map([
        [
          'Smothering Tithe',
          { name: 'Smothering Tithe', front: 'Smothering Tithe.jpg', tokens: [token] }
        ],
        ['Pirate Hat', { name: 'Pirate Hat', front: 'Pirate Hat.jpg', tokens: [token] }]
      ])
    )
    expect(scryfall.postJson).toHaveBeenCalledTimes(2)
    expect(scryfall.postJson.mock.calls[1]![1]).toEqual({ identifiers: [{ id: 'treasure' }] })
    expect(scryfall.getJson).not.toHaveBeenCalled()
  })

  it('matches a face name to its "Front // Back" card', async () => {
    const card = scryfallCard('Shatterskull Smashing // Shatterskull, the Hammer Pass')
    const scryfall = fakeScryfall([card])
    // the fake only matches full names, so have it answer the face-name request directly
    scryfall.postJson.mockResolvedValueOnce({ data: [card] })

    const cards = await createCatalog(await missingCache(), scryfall).lookupAll([
      'Shatterskull Smashing'
    ])

    expect(cards.get('Shatterskull Smashing')?.name).toBe(
      'Shatterskull Smashing // Shatterskull, the Hammer Pass'
    )
    expect(scryfall.getJson).not.toHaveBeenCalled()
  })

  it('prefers a full name over another card with that face name', async () => {
    const adventure = scryfallCard('Bonecrusher Giant // Stomp')
    const stomp = scryfallCard('Stomp')
    const scryfall = fakeScryfall([])
    scryfall.postJson.mockResolvedValueOnce({ data: [stomp, adventure] })

    const cards = await createCatalog(await missingCache(), scryfall).lookupAll([
      'Stomp',
      'Bonecrusher Giant'
    ])

    expect(cards.get('Stomp')?.name).toBe('Stomp')
    expect(cards.get('Bonecrusher Giant')?.name).toBe('Bonecrusher Giant // Stomp')
  })

  it('falls back to fuzzy search for names Scryfall does not match exactly', async () => {
    const scryfall = fakeScryfall([], {
      'https://api.scryfall.com/cards/named?fuzzy=Roiling%20Vorte': scryfallCard('Roiling Vortex')
    })

    const cards = await createCatalog(await missingCache(), scryfall).lookupAll([
      'Roiling Vorte',
      'Notacard'
    ])

    expect(cards.get('Roiling Vorte')?.name).toBe('Roiling Vortex')
    expect(cards.has('Notacard')).toBe(false)
    expect(scryfall.getJson).toHaveBeenCalledTimes(2)
  })

  it('makes no Scryfall requests for an empty list', async () => {
    const scryfall = fakeScryfall([])
    const cards = await createCatalog(await missingCache(), scryfall).lookupAll([])
    expect(cards.size).toBe(0)
    expect(scryfall.postJson).not.toHaveBeenCalled()
  })

  it('reloads the cache when the file changes', async () => {
    const dir = await makeTempDir()
    const cacheFile = await writeCache(dir, {})
    const catalog = createCatalog(cacheFile, fakeScryfall([]))
    expect((await catalog.lookupAll(['Island'])).has('Island')).toBe(false)

    await writeCache(dir, { Island: { name: 'Island', front: 'island.jpg' } })
    const later = new Date(Date.now() + 5000)
    await fs.utimes(cacheFile, later, later)

    expect((await catalog.lookupAll(['Island'])).get('Island')).toEqual({
      name: 'Island',
      front: 'island.jpg'
    })
  })
})

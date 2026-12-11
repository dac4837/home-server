import fs from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ScryfallCard } from '@home/shared'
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

/** A fake Scryfall: /cards/collection answers from `cards`, GETs from `urls`. */
function fakeScryfall(cards: ScryfallCard[], urls: Record<string, ScryfallCard> = {}) {
  const postJson = vi.fn(async (_url: string, body: unknown) => {
    const { identifiers } = body as CollectionBody
    const data = identifiers.flatMap((identifier) => {
      const match =
        'name' in identifier
          ? cards.find((card) => card.name.toLowerCase() === identifier.name.toLowerCase())
          : cards.find((card) => card.id === identifier.id)
      return match ? [match] : []
    })
    return { data }
  })
  const fetchJson = vi.fn(async (url: string) => urls[url] ?? null)
  return {
    postJson: postJson as never,
    fetchJson: fetchJson as never,
    post: postJson,
    get: fetchJson
  }
}

describe('createCardCatalog', () => {
  it('serves cached cards case-insensitively without calling Scryfall', async () => {
    const cacheFile = await writeCache(await makeTempDir(), {
      'Sol Ring': { name: 'Sol Ring', front: 'sol.jpg', oracle_id: 'abc' }
    })
    const scryfall = fakeScryfall([])

    const [card] = await createCardCatalog({ cacheFile, ...scryfall }).lookupAll(['sol ring'])

    expect(card).toEqual({ name: 'Sol Ring', front: 'sol.jpg' })
    expect(scryfall.post).not.toHaveBeenCalled()
    expect(scryfall.get).not.toHaveBeenCalled()
  })

  it('fetches every uncached card in one batch, keeping the order of the request', async () => {
    const cacheFile = await writeCache(await makeTempDir(), {
      Island: { name: 'Island', front: 'island.jpg' }
    })
    const scryfall = fakeScryfall([scryfallCard('Spot'), scryfallCard('Worf')])

    const cards = await createCardCatalog({ cacheFile, ...scryfall }).lookupAll([
      'Worf',
      'Island',
      'Spot',
      'worf'
    ])

    expect(cards.map((card) => card?.name)).toEqual(['Worf', 'Island', 'Spot', 'Worf'])
    expect(scryfall.post).toHaveBeenCalledTimes(1)
    expect(scryfall.post.mock.calls[0]![1]).toEqual({
      identifiers: [{ name: 'Worf' }, { name: 'Spot' }]
    })
    expect(scryfall.get).not.toHaveBeenCalled()
  })

  it('splits more than 75 uncached names into several requests', async () => {
    const names = Array.from({ length: 80 }, (_, i) => `Card ${i}`)
    const scryfall = fakeScryfall(names.map((name) => scryfallCard(name)))

    const cards = await createCardCatalog({
      cacheFile: await missingCache(),
      ...scryfall
    }).lookupAll(names)

    expect(cards.every(Boolean)).toBe(true)
    const sizes = scryfall.post.mock.calls.map(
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

    const cards = await createCardCatalog({
      cacheFile: await missingCache(),
      ...scryfall
    }).lookupAll(['Smothering Tithe', 'Pirate Hat'])

    const token = { name: 'Treasure', front: 'Treasure.jpg' }
    expect(cards).toEqual([
      { name: 'Smothering Tithe', front: 'Smothering Tithe.jpg', tokens: [token] },
      { name: 'Pirate Hat', front: 'Pirate Hat.jpg', tokens: [token] }
    ])
    expect(scryfall.post).toHaveBeenCalledTimes(2)
    expect(scryfall.post.mock.calls[1]![1]).toEqual({ identifiers: [{ id: 'treasure' }] })
    expect(scryfall.get).not.toHaveBeenCalled()
  })

  it('matches a face name to its "Front // Back" card', async () => {
    const card = scryfallCard('Shatterskull Smashing // Shatterskull, the Hammer Pass')
    const scryfall = fakeScryfall([card])
    // the fake only matches full names, so have it answer the face-name request directly
    scryfall.post.mockResolvedValueOnce({ data: [card] })

    const [found] = await createCardCatalog({
      cacheFile: await missingCache(),
      ...scryfall
    }).lookupAll(['Shatterskull Smashing'])

    expect(found?.name).toBe('Shatterskull Smashing // Shatterskull, the Hammer Pass')
    expect(scryfall.get).not.toHaveBeenCalled()
  })

  it('falls back to fuzzy search for names Scryfall does not match exactly', async () => {
    const scryfall = fakeScryfall([], {
      'https://api.scryfall.com/cards/named?fuzzy=Roiling%20Vorte': scryfallCard('Roiling Vortex')
    })

    const [card, missing] = await createCardCatalog({
      cacheFile: await missingCache(),
      ...scryfall
    }).lookupAll(['Roiling Vorte', 'Notacard'])

    expect(card?.name).toBe('Roiling Vortex')
    expect(missing).toBeNull()
    expect(scryfall.get).toHaveBeenCalledTimes(2)
  })

  it('makes no Scryfall requests for an empty list', async () => {
    const scryfall = fakeScryfall([])
    expect(
      await createCardCatalog({ cacheFile: await missingCache(), ...scryfall }).lookupAll([])
    ).toEqual([])
    expect(scryfall.post).not.toHaveBeenCalled()
  })

  it('reloads the cache when the file changes', async () => {
    const dir = await makeTempDir()
    const cacheFile = await writeCache(dir, {})
    const catalog = createCardCatalog({ cacheFile, ...fakeScryfall([]) })
    expect(await catalog.lookupAll(['Island'])).toEqual([null])

    await writeCache(dir, { Island: { name: 'Island', front: 'island.jpg' } })
    const later = new Date(Date.now() + 5000)
    await fs.utimes(cacheFile, later, later)

    expect(await catalog.lookupAll(['Island'])).toEqual([{ name: 'Island', front: 'island.jpg' }])
  })
})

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

describe('createCardCatalog', () => {
  it('serves cached cards case-insensitively without calling Scryfall', async () => {
    const cacheFile = await writeCache(await makeTempDir(), {
      'Sol Ring': { name: 'Sol Ring', front: 'sol.jpg', oracle_id: 'abc' }
    })
    const fetchJson = vi.fn()

    const card = await createCardCatalog({ cacheFile, fetchJson }).lookup('sol ring')

    expect(card).toEqual({ name: 'Sol Ring', front: 'sol.jpg' })
    expect(fetchJson).not.toHaveBeenCalled()
  })

  it('falls back to Scryfall fuzzy search and resolves tokens', async () => {
    const cards: Record<string, ScryfallCard> = {
      'https://api.scryfall.com/cards/named?fuzzy=Smothering%20Tithe': {
        id: '1',
        name: 'Smothering Tithe',
        image_uris: { large: 'tithe.jpg' },
        all_parts: [{ id: '2', name: 'Treasure', type_line: 'Token Artifact', uri: 'token-uri' }]
      },
      'token-uri': { id: '2', name: 'Treasure', image_uris: { large: 'treasure.jpg' } }
    }
    const fetchJson = vi.fn(async (url: string) => cards[url] ?? null) as never
    const cacheFile = path.join(await makeTempDir(), 'missing.json')

    const card = await createCardCatalog({ cacheFile, fetchJson }).lookup('Smothering Tithe')

    expect(card).toEqual({
      name: 'Smothering Tithe',
      front: 'tithe.jpg',
      tokens: [{ name: 'Treasure', front: 'treasure.jpg' }]
    })
  })

  it('returns null when Scryfall has no match', async () => {
    const cacheFile = path.join(await makeTempDir(), 'missing.json')
    const catalog = createCardCatalog({ cacheFile, fetchJson: async () => null })
    expect(await catalog.lookup('Notacard')).toBeNull()
  })

  it('reloads the cache when the file changes', async () => {
    const dir = await makeTempDir()
    const cacheFile = await writeCache(dir, {})
    const catalog = createCardCatalog({ cacheFile, fetchJson: async () => null })
    expect(await catalog.lookup('Island')).toBeNull()

    await writeCache(dir, { Island: { name: 'Island', front: 'island.jpg' } })
    const later = new Date(Date.now() + 5000)
    await fs.utimes(cacheFile, later, later)

    expect(await catalog.lookup('Island')).toEqual({ name: 'Island', front: 'island.jpg' })
  })
})

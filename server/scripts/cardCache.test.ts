import { describe, expect, it, vi } from 'vitest'
import type { ScryfallCard } from '@home/shared'
import { applyCustomArt, buildCardCache, shouldSkipCard } from './cardCache.ts'

const card = (overrides: Partial<ScryfallCard>): ScryfallCard => ({
  id: 'id',
  name: 'Card',
  type_line: 'Creature',
  image_status: 'highres_scan',
  image_uris: { large: 'card.jpg' },
  ...overrides
})

describe('shouldSkipCard', () => {
  it('skips tokens, art cards and cards without images', () => {
    expect(shouldSkipCard(card({}))).toBe(false)
    expect(shouldSkipCard(card({ type_line: 'Token Creature' }))).toBe(true)
    expect(shouldSkipCard(card({ layout: 'art_series' }))).toBe(true)
    expect(shouldSkipCard(card({ image_status: 'missing' }))).toBe(true)
  })
})

describe('buildCardCache', () => {
  it('indexes double-faced cards by each face name', async () => {
    const dfc = card({
      name: 'Delver of Secrets // Insectile Aberration',
      image_uris: undefined,
      card_faces: [
        { name: 'Delver of Secrets', image_uris: { large: 'front.jpg' } },
        { name: 'Insectile Aberration', image_uris: { large: 'back.jpg' } }
      ]
    })

    const cache = await buildCardCache([dfc], vi.fn())

    expect(cache['Delver of Secrets']).toBe(cache['Delver of Secrets // Insectile Aberration'])
    expect(cache['Insectile Aberration']).toMatchObject({ front: 'front.jpg', back: 'back.jpg' })
  })

  it('resolves tokens from bulk data before fetching, fetching each missing token once', async () => {
    const treasure = card({ id: 't1', name: 'Treasure', type_line: 'Token Artifact' })
    const part = (id: string) => ({ id, name: id, type_line: 'Token', uri: id })
    const fetchToken = vi.fn(async () =>
      card({ id: 't2', name: 'Clue', image_uris: { large: 'clue.jpg' } })
    )

    const cache = await buildCardCache(
      [
        treasure,
        card({ id: 'a', name: 'A', all_parts: [part('t1'), part('t2')] }),
        card({ id: 'b', name: 'B', all_parts: [part('t2')] })
      ],
      fetchToken
    )

    expect(cache.Treasure).toBeUndefined()
    expect(cache.A?.tokens?.map((t) => t.name)).toEqual(['Treasure', 'Clue'])
    expect(fetchToken).toHaveBeenCalledOnce()
  })
})

describe('applyCustomArt', () => {
  it('overrides art and fails loudly on unknown cards', () => {
    const cache = { Island: { name: 'Island', front: 'old.jpg' } }
    applyCustomArt(cache, { Island: 'new.jpg' })
    expect(cache.Island.front).toBe('new.jpg')
    expect(() => applyCustomArt(cache, { Typo: 'x' })).toThrow('Typo')
  })
})

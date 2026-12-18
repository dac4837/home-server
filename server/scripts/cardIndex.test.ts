import { describe, expect, it, vi } from 'vitest'
import type { ScryfallCard } from '@home/shared'
import { buildCardIndex, shouldSkipCard } from './cardIndex.ts'

const card = (overrides: Partial<ScryfallCard>): ScryfallCard => ({
  id: 'id',
  name: 'Card',
  type_line: 'Creature',
  image_status: 'highres_scan',
  image_uris: { normal: 'card.jpg' },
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

describe('buildCardIndex', () => {
  it('points at images served by this server', async () => {
    const { index, printings } = await buildCardIndex(
      [card({ id: 'shock', name: 'Shock' })],
      vi.fn()
    )
    expect(index.Shock).toEqual({ name: 'Shock', front: '/magic/shock?name=shock' })
    expect(printings.map((p) => p.id)).toEqual(['shock'])
  })

  it('indexes double-faced cards by each face name', async () => {
    const dfc = card({
      id: 'dfc',
      name: 'Delver of Secrets // Insectile Aberration',
      image_uris: undefined,
      card_faces: [
        { name: 'Delver of Secrets', image_uris: { normal: 'front.jpg' } },
        { name: 'Insectile Aberration', image_uris: { normal: 'back.jpg' } }
      ]
    })

    const { index } = await buildCardIndex([dfc], vi.fn())

    expect(index['Delver of Secrets']).toBe(index['Delver of Secrets // Insectile Aberration'])
    expect(index['Insectile Aberration']).toMatchObject({
      front: '/magic/dfc?name=delver-of-secrets',
      back: '/magic/dfc/back?name=insectile-aberration'
    })
  })

  it('prefers a card with the full name over a face name', async () => {
    const { index } = await buildCardIndex(
      [
        card({ id: 'adventure', name: 'Bonecrusher Giant // Stomp' }),
        card({ id: 'stomp', name: 'Stomp' })
      ],
      vi.fn()
    )
    expect(index.Stomp?.name).toBe('Stomp')
    expect(index['Bonecrusher Giant']?.name).toBe('Bonecrusher Giant // Stomp')
  })

  it('uses the last printing of each name', async () => {
    const { index, printings } = await buildCardIndex(
      [card({ id: 'old', name: 'Shock' }), card({ id: 'new', name: 'Shock' })],
      vi.fn()
    )
    expect(index.Shock?.front).toBe('/magic/new?name=shock')
    expect(printings.map((p) => p.id)).toEqual(['new'])
  })

  it('resolves tokens from bulk data before fetching, fetching each missing token once', async () => {
    const treasure = card({ id: 't1', name: 'Treasure', type_line: 'Token Artifact' })
    const part = (id: string) => ({ id, name: id, type_line: 'Token', uri: id })
    const fetchToken = vi.fn(async () => card({ id: 't2', name: 'Clue' }))

    const { index, printings } = await buildCardIndex(
      [
        treasure,
        card({ id: 'a', name: 'A', all_parts: [part('t1'), part('t2')] }),
        card({ id: 'b', name: 'B', all_parts: [part('t2')] })
      ],
      fetchToken
    )

    expect(index.Treasure).toBeUndefined()
    expect(index.A?.tokens?.map((t) => t.name)).toEqual(['Treasure', 'Clue'])
    expect(fetchToken).toHaveBeenCalledOnce()
    expect(printings.map((p) => p.id).sort()).toEqual(['a', 'b', 't1', 't2'])
  })

  it('uploads custom art too and fails loudly on unknown cards or ids', async () => {
    const cards = [card({ id: 'pretty', name: 'Island' }), card({ id: 'default', name: 'Island' })]

    const { index, printings } = await buildCardIndex(cards, vi.fn(), { Island: 'pretty' })
    expect(index.Island?.front).toBe('/magic/default?name=island')
    expect(printings.map((p) => p.id).sort()).toEqual(['default', 'pretty'])

    await expect(buildCardIndex(cards, vi.fn(), { Typo: 'pretty' })).rejects.toThrow('Typo')
    await expect(buildCardIndex(cards, vi.fn(), { Island: 'nope' })).rejects.toThrow('nope')
  })
})

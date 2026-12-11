import { describe, expect, it, vi } from 'vitest'
import type { CardMetadata } from '@home/shared'
import type { CardCatalog } from './cardCatalog.ts'
import { buildDeck, collectTokens, countCardNames, notFoundMessage } from './deckBuilder.ts'

const catalog = (cards: Record<string, CardMetadata>): CardCatalog => ({
  lookupAll: async (names) =>
    new Map(names.filter((name) => cards[name]).map((name) => [name, cards[name]!]))
})

describe('countCardNames', () => {
  it('groups duplicates in first-seen order and drops blanks', () => {
    expect(countCardNames(['Island', 'Sol Ring', ' Island ', ''])).toEqual([
      { name: 'Island', quantity: 2 },
      { name: 'Sol Ring', quantity: 1 }
    ])
  })
})

describe('collectTokens', () => {
  it('dedupes by name and image, sorted case-insensitively', () => {
    const treasure = { name: 'Treasure', front: 't.jpg' }
    const tokens = collectTokens([
      { name: 'A', front: 'a', quantity: 1, tokens: [treasure, { name: 'angel', front: 'x' }] },
      { name: 'B', front: 'b', quantity: 1, tokens: [treasure] }
    ])
    expect(tokens.map((t) => t.name)).toEqual(['angel', 'Treasure'])
  })
})

describe('buildDeck', () => {
  it('resolves known cards and reports unknown ones', async () => {
    const result = await buildDeck(
      {
        commanders: [],
        mainBoard: [
          { name: 'Sol Ring', quantity: 2 },
          { name: 'Notacard', quantity: 1 }
        ],
        sideBoard: [{ name: 'Fake Sideboard Card', quantity: 1 }]
      },
      catalog({ 'Sol Ring': { name: 'Sol Ring', front: 'sol.jpg' } })
    )

    expect(result).toEqual({
      deck: {
        commanders: [],
        mainBoard: [{ name: 'Sol Ring', front: 'sol.jpg', quantity: 2 }],
        sideBoard: [],
        tokens: []
      },
      notFound: ['Notacard', 'Fake Sideboard Card']
    })
  })

  it('collects tokens from the mainboard and sideboard', async () => {
    const treasure = { name: 'Treasure', front: 't.jpg' }
    const clue = { name: 'Clue', front: 'c.jpg' }
    const result = await buildDeck(
      {
        commanders: [],
        mainBoard: [{ name: 'Main', quantity: 1 }],
        sideBoard: [{ name: 'Side', quantity: 2 }]
      },
      catalog({
        Main: { name: 'Main', front: 'm.jpg', tokens: [treasure] },
        Side: { name: 'Side', front: 's.jpg', tokens: [clue, treasure] }
      })
    )

    expect(result.deck?.sideBoard).toEqual([expect.objectContaining({ name: 'Side', quantity: 2 })])
    expect(result.deck?.tokens).toEqual([clue, treasure])
  })

  it('puts commanders in their own list and collects their tokens', async () => {
    const soldier = { name: 'Soldier', front: 'so.jpg' }
    const result = await buildDeck(
      {
        commanders: [
          { name: 'Partner A', quantity: 1 },
          { name: 'Partner B', quantity: 1 }
        ],
        mainBoard: [{ name: 'Island', quantity: 3 }],
        sideBoard: []
      },
      catalog({
        'Partner A': { name: 'Partner A', front: 'a.jpg', tokens: [soldier] },
        'Partner B': { name: 'Partner B', front: 'b.jpg' },
        Island: { name: 'Island', front: 'i.jpg' }
      })
    )

    expect(result.deck?.commanders.map((card) => card.name)).toEqual(['Partner A', 'Partner B'])
    expect(result.deck?.mainBoard).toEqual([expect.objectContaining({ name: 'Island' })])
    expect(result.deck?.tokens).toEqual([soldier])
  })

  it('looks up the whole deck in one call', async () => {
    const lookupAll = vi.fn(
      async (names: string[]) =>
        new Map(names.map((name) => [name, { name, front: `${name}.jpg` }]))
    )

    const result = await buildDeck(
      {
        commanders: [{ name: 'Atraxa', quantity: 1 }],
        mainBoard: [{ name: 'Island', quantity: 2 }],
        sideBoard: [{ name: 'Negate', quantity: 1 }]
      },
      { lookupAll }
    )

    expect(lookupAll).toHaveBeenCalledOnce()
    expect(lookupAll).toHaveBeenCalledWith(['Atraxa', 'Island', 'Negate'])
    expect(result.deck?.commanders[0]).toMatchObject({ name: 'Atraxa', quantity: 1 })
    expect(result.deck?.mainBoard[0]).toMatchObject({ name: 'Island', quantity: 2 })
    expect(result.deck?.sideBoard[0]).toMatchObject({ name: 'Negate', quantity: 1 })
  })

  it('returns a deck with only a sideboard', async () => {
    const result = await buildDeck(
      { commanders: [], mainBoard: [], sideBoard: [{ name: 'Negate', quantity: 1 }] },
      catalog({ Negate: { name: 'Negate', front: 'n.jpg' } })
    )
    expect(result.deck?.sideBoard).toHaveLength(1)
  })

  it('returns no deck when nothing matched', async () => {
    const result = await buildDeck(
      { commanders: [], mainBoard: [{ name: 'Nope', quantity: 1 }], sideBoard: [] },
      catalog({})
    )
    expect(result.deck).toBeNull()
  })
})

describe('notFoundMessage', () => {
  it('lists missing cards', () => {
    expect(notFoundMessage(['A', 'B'])).toBe('Could not find: A, B.')
    expect(notFoundMessage([])).toBe('')
  })
})

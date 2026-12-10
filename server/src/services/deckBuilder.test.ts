import { describe, expect, it } from 'vitest'
import type { CardMetadata } from '@home/shared'
import type { CardCatalog } from './cardCatalog.ts'
import { buildDeck, collectTokens, countCardNames } from './deckBuilder.ts'

const catalog = (cards: Record<string, CardMetadata>): CardCatalog => ({
  lookup: async (name) => cards[name] ?? null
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
      [
        { name: 'Sol Ring', quantity: 2 },
        { name: 'Notacard', quantity: 1 }
      ],
      catalog({ 'Sol Ring': { name: 'Sol Ring', front: 'sol.jpg' } })
    )

    expect(result).toEqual({
      deck: {
        commanders: [],
        mainBoard: [{ name: 'Sol Ring', front: 'sol.jpg', quantity: 2 }],
        tokens: []
      },
      notFound: ['Notacard']
    })
  })

  it('returns no deck when nothing matched', async () => {
    const result = await buildDeck([{ name: 'Nope', quantity: 1 }], catalog({}))
    expect(result.deck).toBeNull()
  })
})

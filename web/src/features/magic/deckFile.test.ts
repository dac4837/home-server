import { describe, expect, it } from 'vitest'
import { exportFileName, thumbnailUrl } from './deckFile.ts'

describe('exportFileName', () => {
  it('bases the name on the uploaded file', () => {
    expect(exportFileName('decks/My Deck.json', 42)).toBe('My Deck-42.json')
  })

  it('defaults to "deck"', () => {
    expect(exportFileName(null, 42)).toBe('deck-42.json')
  })
})

describe('thumbnailUrl', () => {
  it('swaps Scryfall large images for small ones', () => {
    expect(thumbnailUrl('https://cards.scryfall.io/large/front/a.jpg')).toBe(
      'https://cards.scryfall.io/small/front/a.jpg'
    )
  })

  it('leaves other URLs alone', () => {
    expect(thumbnailUrl('https://i.imgur.com/x.jpeg')).toBe('https://i.imgur.com/x.jpeg')
  })
})

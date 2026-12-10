import { describe, expect, it } from 'vitest'
import { deckNameFromFile, exportFileName, sanitizeFileName, thumbnailUrl } from './deckFile.ts'

describe('exportFileName', () => {
  it('uses the deck name', () => {
    expect(exportFileName('My Deck', 42)).toBe('My Deck.json')
  })

  it('strips characters that are not allowed in file names', () => {
    expect(exportFileName('Challenger Deck 2021: Mono-Red Aggro', 42)).toBe(
      'Challenger Deck 2021 Mono-Red Aggro.json'
    )
    expect(exportFileName('a/b\\c*d?"e"<f>|g', 42)).toBe('abcdefg.json')
  })

  it('does not double the extension', () => {
    expect(exportFileName('My Deck.JSON', 42)).toBe('My Deck.json')
  })

  it('falls back to deck-<date> when there is no usable name', () => {
    expect(exportFileName('', 42)).toBe('deck-42.json')
    expect(exportFileName('  ', 42)).toBe('deck-42.json')
    expect(exportFileName('?*:', 42)).toBe('deck-42.json')
    expect(exportFileName('...', 42)).toBe('deck-42.json')
  })
})

describe('sanitizeFileName', () => {
  it('collapses whitespace and drops control characters', () => {
    expect(sanitizeFileName('  Mono\tRed \n  Aggro\u0000 ')).toBe('Mono Red Aggro')
  })

  it('drops leading and trailing dots, which some systems reject', () => {
    expect(sanitizeFileName('..hidden. ')).toBe('hidden')
  })

  it('keeps names to a sensible length', () => {
    expect(sanitizeFileName('a'.repeat(300))).toHaveLength(100)
  })

  it('keeps accents and other letters', () => {
    expect(sanitizeFileName('Déjà Vu 赤')).toBe('Déjà Vu 赤')
  })
})

describe('deckNameFromFile', () => {
  it('removes the extension', () => {
    expect(deckNameFromFile('My Deck.json')).toBe('My Deck')
    expect(deckNameFromFile('deck.v2.json')).toBe('deck.v2')
    expect(deckNameFromFile('noextension')).toBe('noextension')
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

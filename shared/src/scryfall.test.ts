import { describe, expect, it } from 'vitest'
import { getCardImages, getTokenParts, type ScryfallCard } from './scryfall.ts'

const baseCard: ScryfallCard = { id: '1', name: 'Sol Ring' }

describe('getCardImages', () => {
  it('uses image_uris for single-faced cards', () => {
    const card = { ...baseCard, image_uris: { large: 'front.jpg', small: 'front-small.jpg' } }
    expect(getCardImages(card)).toEqual({ front: 'front.jpg' })
    expect(getCardImages(card, 'small')).toEqual({ front: 'front-small.jpg' })
  })

  it('uses card_faces for double-faced cards', () => {
    const card: ScryfallCard = {
      ...baseCard,
      card_faces: [
        { name: 'Front', image_uris: { large: 'a.jpg' } },
        { name: 'Back', image_uris: { large: 'b.jpg' } }
      ]
    }
    expect(getCardImages(card)).toEqual({ front: 'a.jpg', back: 'b.jpg' })
  })

  it('falls back to image_uris when faces share one image (split cards)', () => {
    const card: ScryfallCard = {
      ...baseCard,
      image_uris: { large: 'split.jpg' },
      card_faces: [{ name: 'Fire' }, { name: 'Ice' }]
    }
    expect(getCardImages(card)).toEqual({ front: 'split.jpg' })
  })

  it('returns null when there is no image', () => {
    expect(getCardImages(baseCard)).toBeNull()
  })
})

describe('getTokenParts', () => {
  it('keeps only tokens and emblems', () => {
    const part = (name: string, type_line: string) => ({ id: name, name, type_line, uri: name })
    const card: ScryfallCard = {
      ...baseCard,
      all_parts: [
        part('Self', 'Artifact'),
        part('Treasure', 'Token Artifact — Treasure'),
        part('Emblem', 'Emblem — Teferi')
      ]
    }
    expect(getTokenParts(card).map((p) => p.name)).toEqual(['Treasure', 'Emblem'])
  })
})

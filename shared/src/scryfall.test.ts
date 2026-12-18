import { describe, expect, it } from 'vitest'
import {
  cardImagePath,
  faceName,
  getCardImages,
  getTokenParts,
  hostedCardImages,
  nameSlug,
  parseScryfallImageUrl,
  type ScryfallCard
} from './scryfall.ts'

const baseCard: ScryfallCard = { id: '1', name: 'Sol Ring' }

describe('getCardImages', () => {
  it('uses image_uris for single-faced cards', () => {
    const card = { ...baseCard, image_uris: { normal: 'front.jpg', small: 'front-small.jpg' } }
    expect(getCardImages(card)).toEqual({ front: 'front.jpg' })
  })

  it('uses card_faces for double-faced cards', () => {
    const card: ScryfallCard = {
      ...baseCard,
      card_faces: [
        { name: 'Front', image_uris: { normal: 'a.jpg' } },
        { name: 'Back', image_uris: { normal: 'b.jpg' } }
      ]
    }
    expect(getCardImages(card)).toEqual({ front: 'a.jpg', back: 'b.jpg' })
  })

  it('falls back to image_uris when faces share one image (split cards)', () => {
    const card: ScryfallCard = {
      ...baseCard,
      image_uris: { normal: 'split.jpg' },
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

const SHOCK_ID = 'f9b2ff2a-6dfe-4635-8da2-22d525e82b94'

describe('parseScryfallImageUrl', () => {
  it('reads the id and side from image URLs of any size and host', () => {
    expect(
      parseScryfallImageUrl(`https://cards.scryfall.io/large/front/f/9/${SHOCK_ID}.jpg?1783946552`)
    ).toEqual({ id: SHOCK_ID, side: 'front' })
    expect(parseScryfallImageUrl(`https://cards.scryfall.io/png/back/f/9/${SHOCK_ID}.png`)).toEqual(
      { id: SHOCK_ID, side: 'back' }
    )
    expect(
      parseScryfallImageUrl(
        `https://c1.scryfall.com/file/scryfall-cards/normal/front/f/9/${SHOCK_ID}.jpg?1562`
      )
    ).toEqual({ id: SHOCK_ID, side: 'front' })
  })

  it('ignores other URLs', () => {
    expect(parseScryfallImageUrl('https://i.imgur.com/Hg8CwwU.jpeg')).toBeNull()
    expect(parseScryfallImageUrl(`https://evil.example/large/front/f/9/${SHOCK_ID}.jpg`)).toBeNull()
    expect(
      parseScryfallImageUrl(`https://scryfall.io.evil.example/front/f/9/${SHOCK_ID}.jpg`)
    ).toBeNull()
    expect(
      parseScryfallImageUrl('https://cards.scryfall.io/large/front/f/9/not-an-id.jpg')
    ).toBeNull()
    expect(parseScryfallImageUrl(`/magic/${SHOCK_ID}?name=shock`)).toBeNull()
  })
})

describe('nameSlug', () => {
  it('makes a readable URL-safe name', () => {
    expect(nameSlug("Kodama's Reach")).toBe('kodamas-reach')
    expect(nameSlug('Lim-Dûl the Necromancer')).toBe('lim-dul-the-necromancer')
    expect(nameSlug('Fire // Ice')).toBe('fire-ice')
    expect(nameSlug('???')).toBe('')
  })
})

describe('faceName', () => {
  it('picks a side of a double-faced name and keeps other names whole', () => {
    const delver = 'Delver of Secrets // Insectile Aberration'
    expect(faceName(delver, 'front')).toBe('Delver of Secrets')
    expect(faceName(delver, 'back')).toBe('Insectile Aberration')
    expect(faceName('Shock', 'back')).toBe('Shock')
  })
})

describe('cardImagePath', () => {
  it('points at this server, with the name only as a hint', () => {
    expect(cardImagePath(SHOCK_ID, 'front', 'Shock')).toBe(`/magic/${SHOCK_ID}?name=shock`)
    expect(cardImagePath(SHOCK_ID, 'back', 'Insectile Aberration')).toBe(
      `/magic/${SHOCK_ID}/back?name=insectile-aberration`
    )
    expect(cardImagePath(SHOCK_ID, 'front', '')).toBe(`/magic/${SHOCK_ID}`)
  })
})

describe('hostedCardImages', () => {
  it('names each side after its face', () => {
    const card: ScryfallCard = {
      id: 'dfc',
      name: 'Delver of Secrets // Insectile Aberration',
      card_faces: [
        { name: 'Delver of Secrets', image_uris: { normal: 'a.jpg' } },
        { name: 'Insectile Aberration', image_uris: { normal: 'b.jpg' } }
      ]
    }
    expect(hostedCardImages(card)).toEqual({
      front: '/magic/dfc?name=delver-of-secrets',
      back: '/magic/dfc/back?name=insectile-aberration'
    })
  })

  it('uses one image for single-faced cards and null without one', () => {
    expect(hostedCardImages({ ...baseCard, image_uris: { normal: 'x.jpg' } })).toEqual({
      front: '/magic/1?name=sol-ring'
    })
    expect(hostedCardImages(baseCard)).toBeNull()
  })
})

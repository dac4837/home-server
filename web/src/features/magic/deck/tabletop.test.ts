import { describe, expect, it } from 'vitest'
import { emptyDeck, newCard, type Deck } from './model.ts'
import { DEFAULT_BACK, fromTabletop, toTabletop } from './tabletop.ts'

const strip = (deck: Deck) =>
  Object.fromEntries(
    Object.entries(deck).map(([pile, cards]) => [pile, cards.map(({ id: _id, ...card }) => card)])
  )

describe('toTabletop', () => {
  it('lays piles out left to right, skipping empty ones', () => {
    const deck: Deck = {
      ...emptyDeck(),
      mainboard: [
        newCard({ name: 'Island', front: 'i.jpg' }),
        newCard({ name: 'Sol Ring', front: 's.jpg' })
      ],
      tokens: [newCard({ name: 'Treasure', front: 't.jpg' })]
    }

    const [mainboard, tokens] = toTabletop(deck).ObjectStates

    expect(mainboard).toMatchObject({
      Name: 'DeckCustom',
      Nickname: 'Mainboard',
      ContainedObjects: [{ Name: 'CardCustom' }, { Name: 'CardCustom' }],
      DeckIDs: [100, 200],
      CustomDeck: {
        1: { FaceURL: 'i.jpg', BackURL: DEFAULT_BACK },
        2: { FaceURL: 's.jpg', BackURL: DEFAULT_BACK }
      },
      Transform: { posX: 0, rotZ: 180 }
    })
    expect(tokens).toMatchObject({
      Name: 'CardCustom',
      CardID: 100,
      Nickname: 'Treasure',
      Description: 'Tokens',
      Transform: { posX: 2.2, rotZ: 0 }
    })
  })

  it('exports the sideboard as its own face-down pile on the right', () => {
    const deck: Deck = {
      ...emptyDeck(),
      mainboard: [newCard({ name: 'Island', front: 'i.jpg' })],
      sideboard: [
        newCard({ name: 'Negate', front: 'n.jpg' }),
        newCard({ name: 'Duress', front: 'd.jpg' })
      ],
      commander: [newCard({ name: 'Atraxa', front: 'a.jpg' })]
    }

    const objects = toTabletop(deck).ObjectStates

    expect(objects.map((object) => object.Nickname)).toEqual(['Island', 'Atraxa', 'Sideboard'])
    expect(objects[2]).toMatchObject({
      Name: 'DeckCustom',
      Description: 'Sideboard',
      CustomDeck: { 1: { BackURL: DEFAULT_BACK }, 2: { BackURL: DEFAULT_BACK } },
      Transform: { posX: 4.4, rotZ: 180 }
    })
  })

  it('keeps custom backs for double-sided cards', () => {
    const deck = { ...emptyDeck(), double: [newCard({ name: 'Delver', front: 'a', back: 'b' })] }
    expect(toTabletop(deck).ObjectStates[0]).toMatchObject({
      CustomDeck: { 1: { FaceURL: 'a', BackURL: 'b' } }
    })
  })
})

describe('fromTabletop', () => {
  it('round-trips a deck', () => {
    const deck: Deck = {
      mainboard: [newCard({ name: 'Island', front: 'i' }), newCard({ name: 'Swamp', front: 's' })],
      sideboard: [newCard({ name: 'Negate', front: 'n' })],
      commander: [newCard({ name: 'Atraxa', front: 'a' })],
      tokens: [],
      double: [newCard({ name: 'Delver', front: 'd1', back: 'd2' })]
    }
    expect(strip(fromTabletop(toTabletop(deck)))).toEqual(strip(deck))
  })

  it('accepts double-encoded JSON from old clipboard exports', () => {
    const json = JSON.stringify(
      toTabletop({ ...emptyDeck(), tokens: [newCard({ name: 'Clue', front: 'c' })] })
    )
    expect(fromTabletop(json).tokens).toEqual([expect.objectContaining({ name: 'Clue' })])
  })

  it('sorts piles by title keywords', () => {
    const card = (nickname: string) => ({
      Name: 'Card',
      CardID: 100,
      Nickname: nickname,
      Description: nickname,
      CustomDeck: { 1: { FaceURL: `${nickname}.jpg`, BackURL: DEFAULT_BACK } }
    })
    const deck = fromTabletop({
      ObjectStates: [
        card('My Commanders'),
        card('Tokens 2'),
        card('Double-sided Cards'),
        card('My Sideboard'),
        card('Deck')
      ]
    })
    expect(deck.commander).toHaveLength(1)
    expect(deck.tokens).toHaveLength(1)
    expect(deck.double).toHaveLength(1)
    expect(deck.sideboard).toHaveLength(1)
    expect(deck.mainboard).toHaveLength(1)
  })

  it('rejects decks that use image sheets', () => {
    const sheet = {
      ObjectStates: [
        {
          Name: 'CardCustom',
          CardID: 102,
          Nickname: 'Sheet card',
          CustomDeck: {
            1: { FaceURL: 'sheet.jpg', BackURL: DEFAULT_BACK, NumWidth: 10, NumHeight: 7 }
          }
        }
      ]
    }
    expect(() => fromTabletop(sheet)).toThrow('image sheets')
  })

  it('rejects files that are not decks', () => {
    expect(() => fromTabletop({ hello: 'world' })).toThrow('Not a Tabletop Simulator deck file')
  })
})

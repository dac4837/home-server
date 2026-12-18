import { describe, expect, it } from 'vitest'
import { emptyDeck, newCard, type Deck } from './model.ts'
import { DEFAULT_BACK, fromTabletop, toTabletop } from './tabletop.ts'

const SITE = 'https://example.com'
const SHOCK = 'f9b2ff2a-6dfe-4635-8da2-22d525e82b94'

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

    const [mainboard, tokens] = toTabletop(deck, SITE).ObjectStates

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

  it('lays out mainboard, commander, tokens, double-sided cards, then sideboard', () => {
    const deck: Deck = {
      mainboard: [newCard({ name: 'Island', front: 'i.jpg' })],
      sideboard: [newCard({ name: 'Negate', front: 'n.jpg' })],
      commander: [newCard({ name: 'Atraxa', front: 'a.jpg' })],
      tokens: [newCard({ name: 'Treasure', front: 't.jpg' })],
      double: [newCard({ name: 'Delver', front: 'd1.jpg', back: 'd2.jpg' })]
    }

    const objects = toTabletop(deck, SITE).ObjectStates

    expect(objects.map((object) => object.Nickname)).toEqual([
      'Island',
      'Atraxa',
      'Treasure',
      'Delver',
      'Negate'
    ])
    const positions = objects.map((object) => Number(object.Transform.posX.toFixed(1)))
    expect(positions).toEqual([0, 2.2, 4.4, 6.6, 8.8])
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

    const objects = toTabletop(deck, SITE).ObjectStates

    expect(objects.map((object) => object.Nickname)).toEqual(['Island', 'Atraxa', 'Sideboard'])
    expect(objects[2]).toMatchObject({
      Name: 'DeckCustom',
      Description: 'Sideboard',
      CustomDeck: { 1: { BackURL: DEFAULT_BACK }, 2: { BackURL: DEFAULT_BACK } },
      Transform: { posX: 4.4, rotZ: 180 }
    })
  })

  it("gives this site's image paths its address and leaves other URLs alone", () => {
    const deck = {
      ...emptyDeck(),
      double: [
        newCard({
          name: 'Delver',
          front: `/magic/${SHOCK}?name=delver`,
          back: `/magic/${SHOCK}/back?name=aberration`
        })
      ],
      tokens: [newCard({ name: 'Clue', front: 'https://i.imgur.com/clue.jpg' })]
    }
    const [tokens, double] = toTabletop(deck, SITE).ObjectStates
    expect(double).toMatchObject({
      CustomDeck: {
        1: {
          FaceURL: `${SITE}/magic/${SHOCK}?name=delver`,
          BackURL: `${SITE}/magic/${SHOCK}/back?name=aberration`
        }
      }
    })
    expect(tokens).toMatchObject({ CustomDeck: { 1: { FaceURL: 'https://i.imgur.com/clue.jpg' } } })
  })

  it('keeps custom backs for double-sided cards', () => {
    const deck = { ...emptyDeck(), double: [newCard({ name: 'Delver', front: 'a', back: 'b' })] }
    expect(toTabletop(deck, SITE).ObjectStates[0]).toMatchObject({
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
    expect(strip(fromTabletop(toTabletop(deck, SITE)))).toEqual(strip(deck))
  })

  it('accepts double-encoded JSON from old clipboard exports', () => {
    const json = JSON.stringify(
      toTabletop({ ...emptyDeck(), tokens: [newCard({ name: 'Clue', front: 'c' })] }, SITE)
    )
    expect(fromTabletop(json).tokens).toEqual([expect.objectContaining({ name: 'Clue' })])
  })

  it('replaces Scryfall images with ours and keeps custom ones', () => {
    const deck = fromTabletop({
      ObjectStates: [
        {
          Name: 'CardCustom',
          CardID: 100,
          Nickname: 'Delver of Secrets // Insectile Aberration',
          Description: 'Double-sided Cards',
          CustomDeck: {
            1: {
              FaceURL: `https://cards.scryfall.io/large/front/f/9/${SHOCK}.jpg?1783946552`,
              BackURL: `https://cards.scryfall.io/large/back/f/9/${SHOCK}.jpg?1783946552`
            }
          }
        },
        {
          Name: 'CardCustom',
          CardID: 100,
          Nickname: 'Proxy',
          Description: 'Deck',
          CustomDeck: { 1: { FaceURL: 'https://i.imgur.com/proxy.jpg', BackURL: DEFAULT_BACK } }
        }
      ]
    })
    expect(deck.double[0]).toMatchObject({
      front: `/magic/${SHOCK}?name=delver-of-secrets`,
      back: `/magic/${SHOCK}/back?name=insectile-aberration`
    })
    expect(deck.mainboard[0]).toMatchObject({ front: 'https://i.imgur.com/proxy.jpg' })
    expect(deck.mainboard[0]?.back).toBeUndefined()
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

import type { DeckList } from '@home/shared'
import { describe, expect, it } from 'vitest'
import {
  addCards,
  cardCount,
  changeArt,
  deckFromList,
  emptyDeck,
  findCard,
  newCard,
  removeCard,
  updateCard,
  type Deck
} from './model.ts'

const names = (cards: { name: string }[]) => cards.map((c) => c.name)

describe('deckFromList', () => {
  it('expands quantities and keeps double-faced cards in both piles', () => {
    const list: DeckList = {
      commanders: [{ name: 'Atraxa', front: 'atraxa.jpg', quantity: 1 }],
      mainBoard: [
        { name: 'Island', front: 'island.jpg', quantity: 2 },
        { name: 'Delver', front: 'd1.jpg', back: 'd2.jpg', quantity: 2 }
      ],
      sideBoard: [],
      tokens: [{ name: 'Treasure', front: 't.jpg' }]
    }

    const deck = deckFromList(list)

    expect(names(deck.mainboard)).toEqual(['Island', 'Island', 'Delver', 'Delver'])
    expect(deck.mainboard.every((card) => card.back === undefined)).toBe(true)
    expect(deck.double).toEqual([expect.objectContaining({ name: 'Delver', back: 'd2.jpg' })])
    expect(names(deck.commander)).toEqual(['Atraxa'])
    expect(names(deck.tokens)).toEqual(['Treasure'])
    expect(deck.sideboard).toEqual([])
    expect(new Set([...deck.mainboard, ...deck.double].map((c) => c.id)).size).toBe(5)
  })

  it('treats double-faced sideboard cards like mainboard ones', () => {
    const list: DeckList = {
      commanders: [],
      mainBoard: [{ name: 'Shock', front: 's.jpg', quantity: 4 }],
      sideBoard: [
        { name: 'Negate', front: 'n.jpg', quantity: 2 },
        { name: 'Shatterskull', front: 'f.jpg', back: 'b.jpg', quantity: 2 }
      ],
      tokens: []
    }

    const deck = deckFromList(list)

    expect(names(deck.sideboard)).toEqual(['Negate', 'Negate', 'Shatterskull', 'Shatterskull'])
    expect(deck.sideboard.every((card) => card.back === undefined)).toBe(true)
    expect(deck.double).toEqual([expect.objectContaining({ name: 'Shatterskull', back: 'b.jpg' })])
    expect(deck.mainboard).toHaveLength(4)
  })
})

describe('addCards', () => {
  it('adds copies to the front of the pile', () => {
    const deck = addCards(emptyDeck(), 'tokens', { name: 'Clue', front: 'clue.jpg' }, 2)
    expect(names(deck.tokens)).toEqual(['Clue', 'Clue'])
  })

  it('adds a flippable copy when a double-sided card goes in the mainboard', () => {
    const deck = addCards(emptyDeck(), 'mainboard', { name: 'Delver', front: 'a', back: 'b' }, 2)
    expect(deck.mainboard.map(({ name, front, back }) => ({ name, front, back }))).toEqual([
      { name: 'Delver', front: 'a', back: undefined },
      { name: 'Delver', front: 'a', back: undefined }
    ])
    expect(deck.double).toEqual([expect.objectContaining({ name: 'Delver', back: 'b' })])
    expect(cardCount(deck)).toBe(3)
  })

  it('adds a flippable copy when a double-sided card goes in the sideboard', () => {
    const deck = addCards(emptyDeck(), 'sideboard', { name: 'Delver', front: 'a', back: 'b' }, 2)
    expect(deck.sideboard.map(({ name, front, back }) => ({ name, front, back }))).toEqual([
      { name: 'Delver', front: 'a', back: undefined },
      { name: 'Delver', front: 'a', back: undefined }
    ])
    expect(deck.double).toEqual([expect.objectContaining({ name: 'Delver', back: 'b' })])
    expect(deck.mainboard).toEqual([])
  })

  it('keeps the back when a double-sided card goes in another pile', () => {
    const deck = addCards(emptyDeck(), 'commander', { name: 'Esika', front: 'a', back: 'b' })
    expect(deck.commander).toEqual([expect.objectContaining({ name: 'Esika', back: 'b' })])
    expect(deck.double).toEqual([])
  })

  it('does not mutate the original deck', () => {
    const original = emptyDeck()
    addCards(original, 'mainboard', { name: 'Island', front: 'i' })
    expect(cardCount(original)).toBe(0)
  })
})

describe('editing', () => {
  const setup = (): { deck: Deck; id: string } => {
    const card = newCard({ name: 'Sol Ring', front: 'sol.jpg' })
    return { deck: { ...emptyDeck(), mainboard: [card] }, id: card.id }
  }

  it('updates a card in place', () => {
    const { deck, id } = setup()
    const updated = updateCard(deck, id, { name: 'Sol Ring', front: 'new.jpg' })
    expect(updated.mainboard).toEqual([{ id, name: 'Sol Ring', front: 'new.jpg' }])
  })

  it('moves a card to another pile', () => {
    const { deck, id } = setup()
    const moved = updateCard(deck, id, { name: 'Sol Ring', front: 'sol.jpg' }, 'commander')
    expect(moved.mainboard).toEqual([])
    expect(findCard(moved, id)?.pile).toBe('commander')
  })

  it('moves a card to the sideboard', () => {
    const { deck, id } = setup()
    const moved = updateCard(deck, id, { name: 'Sol Ring', front: 'sol.jpg' }, 'sideboard')
    expect(moved.mainboard).toEqual([])
    expect(moved.sideboard).toEqual([{ id, name: 'Sol Ring', front: 'sol.jpg' }])
  })

  it('removes a card', () => {
    const { deck, id } = setup()
    expect(cardCount(removeCard(deck, id))).toBe(0)
  })

  it('keeps the existing back when new art has none', () => {
    const card = newCard({ name: 'Delver', front: 'a', back: 'b' })
    const deck = { ...emptyDeck(), double: [card] }
    const updated = changeArt(deck, card.id, { name: 'Delver of Secrets', front: 'c' })
    expect(updated.double[0]).toEqual({
      id: card.id,
      name: 'Delver of Secrets',
      front: 'c',
      back: 'b'
    })
  })

  it('does not give a back to cards that have none when changing art', () => {
    const card = newCard({ name: 'Delver', front: 'a' })
    const deck = { ...emptyDeck(), mainboard: [card] }
    const updated = changeArt(deck, card.id, { name: 'Delver', front: 'c', back: 'd' })
    expect(updated.mainboard[0]).toEqual({ id: card.id, name: 'Delver', front: 'c' })
  })

  it('ignores unknown card ids', () => {
    const { deck } = setup()
    expect(removeCard(deck, 'missing')).toBe(deck)
    expect(updateCard(deck, 'missing', { name: 'x', front: 'y' })).toBe(deck)
  })
})

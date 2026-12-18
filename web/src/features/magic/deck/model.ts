import type { DeckList, DeckCard as ListCard } from '@home/shared'

// The editor works on this simple model; Tabletop Simulator JSON is only produced on export
// (see tabletop.ts), so edits never have to juggle CardIDs or CustomDeck slots.

export type PileId = 'mainboard' | 'sideboard' | 'commander' | 'tokens' | 'double'

/** Piles in the order the editor lists them (the Tabletop layout is in tabletop.ts). */
export const PILES: readonly { id: PileId; title: string }[] = [
  { id: 'commander', title: 'Commander' },
  { id: 'mainboard', title: 'Mainboard' },
  { id: 'sideboard', title: 'Sideboard' },
  { id: 'tokens', title: 'Tokens' },
  { id: 'double', title: 'Double-sided Cards' }
]

export const pileTitle = (id: PileId) => PILES.find((pile) => pile.id === id)!.title

/**
 * Double-faced cards in these piles show the standard back (so they shuffle normally), and a
 * flippable copy goes in the double-sided pile.
 */
export const isMainboardOrSideboard = (id: PileId) => id === 'mainboard' || id === 'sideboard'

export interface CardFace {
  name: string
  front: string
  back?: string
}

/** One physical card in the deck (copies are separate cards). */
export interface Card extends CardFace {
  id: string
}

export type Deck = Record<PileId, Card[]>

export const emptyDeck = (): Deck => ({
  mainboard: [],
  sideboard: [],
  commander: [],
  tokens: [],
  double: []
})

export const newCard = ({ name, front, back }: CardFace): Card => ({
  id: crypto.randomUUID(),
  name,
  front,
  ...(back ? { back } : {})
})

const copies = (face: CardFace, quantity: number) =>
  Array.from({ length: Math.max(1, quantity) }, () => newCard(face))

const expand = (cards: ListCard[]) => cards.flatMap((card) => copies(card, card.quantity))

const expandWithoutBacks = (cards: ListCard[]) =>
  expand(cards.map(({ back: _back, ...card }) => card))

export const isDoubleSided = (card: CardFace) => Boolean(card.back)

export function cardCount(deck: Deck): number {
  return PILES.reduce((total, { id }) => total + deck[id].length, 0)
}

/**
 * Builds a deck from the server's card list. Like `addCards`, each double-faced card is kept in
 * the mainboard or sideboard with the standard back (so it shuffles normally) plus one flippable
 * copy in the double-sided pile.
 */
export function deckFromList(list: DeckList): Deck {
  return {
    mainboard: expandWithoutBacks(list.mainBoard),
    sideboard: expandWithoutBacks(list.sideBoard),
    double: [...list.mainBoard, ...list.sideBoard].filter(isDoubleSided).map(newCard),
    commander: expand(list.commanders),
    tokens: list.tokens.map(newCard)
  }
}

/**
 * Adds `quantity` copies to a pile. Double-sided cards added to the mainboard or sideboard go in
 * with the standard back (so they shuffle normally) plus one flippable copy in the double-sided
 * pile.
 */
export function addCards(deck: Deck, pile: PileId, face: CardFace, quantity = 1): Deck {
  if (isMainboardOrSideboard(pile) && face.back) {
    return {
      ...deck,
      [pile]: [...copies({ name: face.name, front: face.front }, quantity), ...deck[pile]],
      double: [newCard(face), ...deck.double]
    }
  }
  return { ...deck, [pile]: [...copies(face, quantity), ...deck[pile]] }
}

export function findCard(deck: Deck, cardId: string): { pile: PileId; card: Card } | null {
  for (const { id } of PILES) {
    const card = deck[id].find((c) => c.id === cardId)
    if (card) return { pile: id, card }
  }
  return null
}

export function removeCard(deck: Deck, cardId: string): Deck {
  const found = findCard(deck, cardId)
  if (!found) return deck
  return { ...deck, [found.pile]: deck[found.pile].filter((c) => c.id !== cardId) }
}

/** Replaces a card's name/images and optionally moves it to another pile. */
export function updateCard(deck: Deck, cardId: string, face: CardFace, pile?: PileId): Deck {
  const found = findCard(deck, cardId)
  if (!found) return deck

  const updated: Card = { id: cardId, name: face.name, front: face.front }
  if (face.back) updated.back = face.back

  const targetPile = pile ?? found.pile
  if (targetPile === found.pile) {
    return { ...deck, [found.pile]: deck[found.pile].map((c) => (c.id === cardId ? updated : c)) }
  }
  const without = removeCard(deck, cardId)
  return { ...without, [targetPile]: [updated, ...without[targetPile]] }
}

/**
 * Swaps in a different printing. Double-sided cards keep their current back if the new printing
 * has none; cards without a custom back (e.g. mainboard copies of double-faced cards) stay that way.
 */
export function changeArt(deck: Deck, cardId: string, art: CardFace): Deck {
  const found = findCard(deck, cardId)
  if (!found) return deck
  const back = found.card.back ? (art.back ?? found.card.back) : undefined
  return updateCard(deck, cardId, { ...art, back })
}

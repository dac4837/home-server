import { PILES, emptyDeck, newCard, type Card, type Deck, type PileId } from './model.ts'

// Conversion between the editor's Deck and Tabletop Simulator saved-object JSON.

/** A deck file we can't use; the message is safe to show to the user. */
export class DeckFormatError extends Error {}

export const DEFAULT_BACK = 'https://i.imgur.com/Hg8CwwU.jpeg'

interface Transform {
  posX: number
  posY: number
  posZ: number
  rotX: number
  rotY: number
  rotZ: number
  scaleX: number
  scaleY: number
  scaleZ: number
}

interface CustomDeckEntry {
  FaceURL: string
  BackURL: string
  NumHeight: number
  NumWidth: number
  BackIsHidden: boolean
}

type CustomDeck = Record<string, CustomDeckEntry>

interface TtsCard {
  Name: 'CardCustom'
  CardID: number
  Nickname: string
  Description?: string
  CustomDeck?: CustomDeck
  Transform: Transform
}

interface TtsDeck {
  Name: 'DeckCustom'
  Nickname: string
  Description: string
  ContainedObjects: TtsCard[]
  DeckIDs: number[]
  CustomDeck: CustomDeck
  Transform: Transform
}

export type TtsObject = TtsCard | TtsDeck

export interface TtsSave {
  ObjectStates: TtsObject[]
}

/** Piles in table order (left to right) and whether they are dealt face up. */
const EXPORT_LAYOUT: readonly { pile: PileId; faceUp: boolean }[] = [
  { pile: 'mainboard', faceUp: false },
  { pile: 'double', faceUp: true },
  { pile: 'commander', faceUp: true },
  { pile: 'tokens', faceUp: true },
  { pile: 'sideboard', faceUp: false }
]

const PILE_SPACING = 2.2

const transform = (posX: number, posY: number, faceUp: boolean): Transform => ({
  posX,
  posY,
  posZ: 0,
  rotX: 0,
  rotY: 180,
  rotZ: faceUp ? 0 : 180,
  scaleX: 1,
  scaleY: 1,
  scaleZ: 1
})

const customDeckEntry = (card: Card): CustomDeckEntry => ({
  FaceURL: card.front,
  BackURL: card.back ?? DEFAULT_BACK,
  NumHeight: 1,
  NumWidth: 1,
  BackIsHidden: true
})

// TTS identifies a card as CustomDeck key * 100 (+ index within a sheet; ours are 1x1)
const cardId = (slot: number) => slot * 100

function toTtsObject(cards: Card[], title: string, position: Transform): TtsObject {
  if (cards.length === 1) {
    const card = cards[0]!
    return {
      Name: 'CardCustom',
      CardID: cardId(1),
      Nickname: card.name,
      Description: title,
      CustomDeck: { 1: customDeckEntry(card) },
      Transform: position
    }
  }

  const slots = cards.map((_, index) => index + 1)
  return {
    Name: 'DeckCustom',
    Nickname: title,
    Description: title,
    ContainedObjects: cards.map((card, index) => ({
      Name: 'CardCustom',
      CardID: cardId(slots[index]!),
      Nickname: card.name,
      Transform: transform(0, 0, false)
    })),
    DeckIDs: slots.map(cardId),
    CustomDeck: Object.fromEntries(
      cards.map((card, index) => [slots[index], customDeckEntry(card)])
    ),
    Transform: position
  }
}

export function toTabletop(deck: Deck): TtsSave {
  const piles = EXPORT_LAYOUT.filter(({ pile }) => deck[pile].length > 0)
  return {
    ObjectStates: piles.map(({ pile, faceUp }, index) =>
      toTtsObject(
        deck[pile],
        PILES.find((p) => p.id === pile)!.title,
        transform(index * PILE_SPACING, 1, faceUp)
      )
    )
  }
}

function pileForTitle(title: string): PileId {
  const normalized = title.toLowerCase()
  if (normalized.includes('commander')) return 'commander'
  if (normalized.includes('token')) return 'tokens'
  // before "sideboard": our "Double-sided Cards" title also contains "side"
  if (normalized.includes('double')) return 'double'
  if (normalized.includes('sideboard')) return 'sideboard'
  return 'mainboard'
}

function cardFromTts(card: TtsCard, customDeck: CustomDeck | undefined): Card | null {
  const entry = customDeck?.[String(Math.floor(card.CardID / 100))]
  if (!entry?.FaceURL) return null
  // A sheet holds many faces and CardID picks the cell; we only model one image per card.
  if ((entry.NumWidth ?? 1) * (entry.NumHeight ?? 1) > 1) {
    throw new DeckFormatError('Decks that use card image sheets are not supported')
  }
  const back = entry.BackURL && entry.BackURL !== DEFAULT_BACK ? entry.BackURL : undefined
  return newCard({ name: card.Nickname ?? '', front: entry.FaceURL, back })
}

function parseSave(json: unknown): TtsSave {
  // older exports from "Copy to Clipboard" were JSON-encoded twice
  const value = typeof json === 'string' ? (JSON.parse(json) as unknown) : json
  const objects = (value as Partial<TtsSave> | null)?.ObjectStates
  if (!Array.isArray(objects)) throw new DeckFormatError('Not a Tabletop Simulator deck file')
  return { ObjectStates: objects }
}

/** Reads a Tabletop Simulator deck file, sorting piles into the editor's buckets by name. */
export function fromTabletop(json: unknown): Deck {
  const deck = emptyDeck()
  for (const object of parseSave(json).ObjectStates) {
    if (!object) continue
    const pile = pileForTitle(object.Description || object.Nickname || '')
    const cards =
      object.Name === 'DeckCustom'
        ? (object.ContainedObjects ?? []).map((card) => cardFromTts(card, object.CustomDeck))
        : [cardFromTts(object, object.CustomDeck)]
    deck[pile].push(...cards.filter((card): card is Card => card !== null))
  }
  return deck
}

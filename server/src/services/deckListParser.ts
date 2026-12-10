import type { CardRequest, DeckRequest } from './deckBuilder.ts'

// Reads deck lists pasted from TappedOut, Wizards/MTG Arena, Moxfield, MTGGoldfish, mtg.wtf and
// Archidekt. Every card line starts with a quantity ("4" or "4x"); any other line is a section
// header such as "Deck" or "SIDEBOARD:".

const CARD_LINE = /^(\d+)x?\s+(.+)$/i

/** The deck's title: "Name Mono-Red Aggro" (TappedOut) or "// NAME: Mono-Red Aggro" (mtg.wtf). */
const NAME_LINE = /^(?:\/\/\s*)?name:?\s+(.+)$/i

/** Archidekt marks sideboard cards with a category tag, e.g. "[Sideboard,Removal]". */
const SIDEBOARD_TAG = /\[[^\]]*sideboard[^\]]*\]/i

/** Printing details after the name, removed in this order. */
const PRINTING_DETAILS = [
  /\[[^\]]*\]/g, // tags and mtg.wtf printings: [Removal], [ELD:124]
  /\*[A-Z]+\*/gi, // foil/etched markers: *F*, *E*
  /\s\([A-Z0-9]+\)(\s+\S+)?\s*$/i // set code and collector number: (ZNR) 133, (plst) ELD-120
]

type Board = 'mainBoard' | 'sideBoard'

export interface ParsedDeckList extends DeckRequest {
  /** The deck's title, when the list has one. */
  name?: string
}

/**
 * Parses a pasted deck list into card names and quantities. Sideboard cards follow a header
 * containing "sideboard" or, in MTGGoldfish lists (no headers), the first blank line after the
 * main deck. Repeated names in a board are combined.
 */
export function parseDeckList(text: string): ParsedDeckList {
  const boards: Record<Board, Map<string, CardRequest>> = {
    mainBoard: new Map(),
    sideBoard: new Map()
  }
  let deckName: string | undefined
  let board: Board = 'mainBoard'
  let seenCards = false
  let blankAfterCards = false

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) {
      blankAfterCards = seenCards
      continue
    }

    const nameMatch = NAME_LINE.exec(line)
    if (nameMatch) {
      deckName ??= nameMatch[1]?.trim()
      continue
    }
    if (line.startsWith('//')) continue

    const match = CARD_LINE.exec(line)
    if (!match) {
      board = /sideboard/i.test(line) ? 'sideBoard' : 'mainBoard'
      blankAfterCards = false
      continue
    }
    if (blankAfterCards) board = 'sideBoard'
    blankAfterCards = false
    seenCards = true

    const [, count = '', rest = ''] = match
    const quantity = Number(count)
    const name = PRINTING_DETAILS.reduce(
      (value, pattern) => value.replace(pattern, ''),
      rest
    ).trim()
    if (!name || quantity < 1) continue

    const cards = boards[SIDEBOARD_TAG.test(rest) ? 'sideBoard' : board]
    const key = name.toLowerCase()
    const existing = cards.get(key)
    if (existing) existing.quantity += quantity
    else cards.set(key, { name, quantity })
  }

  return {
    mainBoard: [...boards.mainBoard.values()],
    sideBoard: [...boards.sideBoard.values()],
    name: deckName
  }
}

import type { CardRequest, DeckRequest } from './deckBuilder.ts'

// Reads deck lists pasted from TappedOut, Wizards/MTG Arena, Moxfield, MTGGoldfish, mtg.wtf and
// Archidekt. Every card line starts with a quantity ("4" or "4x"); any other line is a section
// header such as "Deck", "Commander" or "SIDEBOARD:".

const CARD_LINE = /^(\d+)x?\s+(.+)$/i

/** The deck's title: "Name Mono-Red Aggro" (TappedOut) or "// NAME: Mono-Red Aggro" (mtg.wtf). */
const NAME_LINE = /^(?:\/\/\s*)?name:?\s+(.+)$/i

/** Archidekt marks sideboard cards with a category tag, e.g. "[Sideboard,Removal]". */
const SIDEBOARD_TAG = /\[[^\]]*sideboard[^\]]*\]/i

/** ...and commanders too: "[Commander{top}]". */
const COMMANDER_TAG = /\[[^\]]*commander[^\]]*\]/i

/** TappedOut starts the commander's section with a "Commander" header. */
const COMMANDER_HEADER = /^commanders?\b/i

/** mtg.wtf prefixes the commander's own line: "COMMANDER: 1 Jean-Luc Picard, Luminary". */
const COMMANDER_PREFIX = /^commanders?:\s+(?=\d)/i

/** Printing details after the name, removed in this order. */
const PRINTING_DETAILS = [
  /\[[^\]]*\]/g, // tags and mtg.wtf printings: [Removal], [ELD:124]
  /\*[A-Z]+\*/gi, // foil/etched markers: *F*, *E*
  /\s\([A-Z0-9]+\)(\s+\S+)?\s*$/i // set code and collector number: (ZNR) 133, (plst) ELD-120
]

type Board = 'commanders' | 'mainBoard' | 'sideBoard'

export interface ParsedDeckList extends DeckRequest {
  /** The deck's title, when the list has one. */
  name?: string
}

/**
 * Parses a pasted deck list into card names and quantities. Sideboard cards follow a header
 * containing "sideboard" or, in lists without section headers (MTGGoldfish), the first blank
 * line after the main deck. Commanders (there can be several) follow a "Commander" header, which
 * a blank line ends, or are marked on their own line. Repeated names in a board are combined.
 */
export function parseDeckList(text: string): ParsedDeckList {
  const boards: Record<Board, Map<string, CardRequest>> = {
    commanders: new Map(),
    mainBoard: new Map(),
    sideBoard: new Map()
  }
  let deckName: string | undefined
  let board: Board = 'mainBoard'
  // once a list has headers (other than "Commander"), blank lines don't start the sideboard
  let hasSections = false
  // whether the current section has cards yet, so a blank line right after a header is ignored
  let seenCards = false
  let blankAfterCards = false

  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.trim()
    const commanderPrefix = COMMANDER_PREFIX.exec(line)
    if (commanderPrefix) line = line.slice(commanderPrefix[0].length)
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
      if (/sideboard/i.test(line)) board = 'sideBoard'
      else if (COMMANDER_HEADER.test(line)) board = 'commanders'
      else board = 'mainBoard'
      if (board !== 'commanders') hasSections = true
      seenCards = false
      blankAfterCards = false
      continue
    }
    // a blank line ends a commander section, and the main deck of a list without headers
    if (blankAfterCards) {
      if (board === 'commanders') board = 'mainBoard'
      else if (!hasSections) board = 'sideBoard'
    }
    blankAfterCards = false
    seenCards = true

    const [, count = '', rest = ''] = match
    const quantity = Number(count)
    const name = PRINTING_DETAILS.reduce(
      (value, pattern) => value.replace(pattern, ''),
      rest
    ).trim()
    if (!name || quantity < 1) continue

    const target: Board =
      commanderPrefix || COMMANDER_TAG.test(rest)
        ? 'commanders'
        : SIDEBOARD_TAG.test(rest)
          ? 'sideBoard'
          : board
    const cards = boards[target]
    const key = name.toLowerCase()
    const existing = cards.get(key)
    if (existing) existing.quantity += quantity
    else cards.set(key, { name, quantity })
  }

  return {
    commanders: [...boards.commanders.values()],
    mainBoard: [...boards.mainBoard.values()],
    sideBoard: [...boards.sideBoard.values()],
    name: deckName
  }
}

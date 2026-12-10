import type { Deck } from './deck/model.ts'
import { fromTabletop, toTabletop } from './deck/tabletop.ts'

export const deckToJson = (deck: Deck) => JSON.stringify(toTabletop(deck))

const MAX_FILE_NAME_LENGTH = 100

/** Removes what isn't allowed in file names on common systems; may return ''. */
export function sanitizeFileName(name: string): string {
  return name
    .replace(/\s+/g, ' ')
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, '')
    .replace(/^[.\s]+/, '')
    .slice(0, MAX_FILE_NAME_LENGTH)
    .replace(/[.\s]+$/, '')
}

/** The deck name a loaded file starts with: "My Deck.json" -> "My Deck". */
export const deckNameFromFile = (fileName: string) => fileName.replace(/\.[^/.]+$/, '')

/** e.g. "My Deck: v2" -> "My Deck v2.json"; without a usable name, "deck-1700000000000.json". */
export function exportFileName(deckName: string, now = Date.now()): string {
  const base = sanitizeFileName(deckName.replace(/\.json$/i, ''))
  return base ? `${base}.json` : `deck-${now}.json`
}

export async function readDeckFile(file: File): Promise<Deck> {
  return fromTabletop(JSON.parse(await file.text()))
}

/** Scryfall serves smaller renders at the same path with /small/ in place of /large/. */
export const thumbnailUrl = (url: string) => url.replace('/large/', '/small/')

import type { Deck } from './deck/model.ts'
import { fromTabletop, toTabletop } from './deck/tabletop.ts'

export const deckToJson = (deck: Deck) => JSON.stringify(toTabletop(deck))

/** e.g. "my-deck.json" -> "my-deck-1700000000000.json" */
export function exportFileName(sourceName: string | null, now = Date.now()): string {
  const base =
    sourceName
      ?.split('/')
      .pop()
      ?.replace(/\.[^/.]+$/, '') || 'deck'
  return `${base}-${now}.json`
}

export async function readDeckFile(file: File): Promise<Deck> {
  return fromTabletop(JSON.parse(await file.text()))
}

/** Scryfall serves smaller renders at the same path with /small/ in place of /large/. */
export const thumbnailUrl = (url: string) => url.replace('/large/', '/small/')

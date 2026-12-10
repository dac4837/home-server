import type { DeckCard, DeckList, Token } from '@home/shared'
import type { CardCatalog } from './cardCatalog.ts'

export interface CardRequest {
  name: string
  quantity: number
}

export interface DeckRequest {
  mainBoard: CardRequest[]
  sideBoard: CardRequest[]
}

export interface DeckBuildResult {
  deck: DeckList | null
  notFound: string[]
}

/** Collapses repeated names into quantities, keeping first-seen order. */
export function countCardNames(names: string[]): CardRequest[] {
  const counts = new Map<string, number>()
  for (const raw of names) {
    const name = raw.trim()
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return [...counts].map(([name, quantity]) => ({ name, quantity }))
}

/** Unique tokens across all cards, sorted by name. */
export function collectTokens(cards: DeckCard[]): Token[] {
  const tokens = new Map<string, Token>()
  for (const token of cards.flatMap((card) => card.tokens ?? [])) {
    tokens.set(`${token.name}|${token.front}`, token)
  }
  return [...tokens.values()].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  )
}

/** Lists the cards that couldn't be found, or '' if there are none. */
export const notFoundMessage = (notFound: string[]) =>
  notFound.length ? `Could not find: ${notFound.join(', ')}.` : ''

/** Resolves card names to images. Unknown names are reported rather than failing the deck. */
export async function buildDeck(
  request: DeckRequest,
  catalog: CardCatalog
): Promise<DeckBuildResult> {
  const notFound: string[] = []

  const resolve = async (requests: CardRequest[]) => {
    const cards: DeckCard[] = []
    for (const { name, quantity } of requests) {
      const metadata = await catalog.lookup(name)
      if (metadata) cards.push({ ...metadata, quantity })
      else notFound.push(name)
    }
    return cards
  }

  const mainBoard = await resolve(request.mainBoard)
  const sideBoard = await resolve(request.sideBoard)
  const deck =
    mainBoard.length || sideBoard.length
      ? {
          commanders: [],
          mainBoard,
          sideBoard,
          tokens: collectTokens([...mainBoard, ...sideBoard])
        }
      : null
  return { deck, notFound }
}

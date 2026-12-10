import type {
  DeckListRequest,
  DeckListResponse,
  PhotoDeckResponse,
  ScryfallCard
} from '@home/shared'
import { postJson, requestJson } from '../../api/http.ts'

export async function deckFromPhotos(photos: File[]): Promise<PhotoDeckResponse> {
  const body = new FormData()
  photos.forEach((photo) => body.append('photos', photo))
  return requestJson<PhotoDeckResponse>('/api/magic/deck-from-photos', { method: 'POST', body })
}

export async function deckFromPastedList(list: string): Promise<DeckListResponse> {
  const body: DeckListRequest = { list }
  return (await (await postJson('/api/magic/deck-from-list', body)).json()) as DeckListResponse
}

/** Every printing of a card (including promos/extras) for the art picker. */
export async function searchPrintings(
  cardName: string,
  signal?: AbortSignal
): Promise<ScryfallCard[]> {
  const query = new URLSearchParams({ q: `!"${cardName}" include:extras`, unique: 'prints' })
  let url: string | undefined = `https://api.scryfall.com/cards/search?${query}`
  const printings: ScryfallCard[] = []
  while (url) {
    const response = await fetch(url, { signal })
    if (response.status === 404) return printings
    if (!response.ok) throw new Error(`Scryfall search failed (${response.status})`)
    const page = (await response.json()) as {
      data?: ScryfallCard[]
      has_more?: boolean
      next_page?: string
    }
    printings.push(...(page.data ?? []))
    url = page.has_more ? page.next_page : undefined
  }
  return printings
}

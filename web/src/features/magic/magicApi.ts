import type { PhotoDeckResponse, ScryfallCard } from '@home/shared'
import { requestJson } from '../../api/http.ts'

export async function deckFromPhotos(photos: File[]): Promise<PhotoDeckResponse> {
  const body = new FormData()
  photos.forEach((photo) => body.append('photos', photo))
  return requestJson<PhotoDeckResponse>('/api/magic/deck-from-photos', { method: 'POST', body })
}

/** Every printing of a card (including promos/extras) for the art picker. */
export async function searchPrintings(
  cardName: string,
  signal?: AbortSignal
): Promise<ScryfallCard[]> {
  const query = new URLSearchParams({ q: `!"${cardName}" include:extras`, unique: 'prints' })
  const response = await fetch(`https://api.scryfall.com/cards/search?${query}`, { signal })
  if (response.status === 404) return []
  if (!response.ok) throw new Error(`Scryfall search failed (${response.status})`)
  return ((await response.json()) as { data?: ScryfallCard[] }).data ?? []
}

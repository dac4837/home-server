import { HttpError } from './httpError.ts'

// Scryfall asks clients to identify themselves: https://scryfall.com/docs/api#required-headers
export const SCRYFALL_HEADERS = {
  'User-Agent': 'home-server/2.0',
  Accept: 'application/json'
}

// ...and to leave 50-100 ms between requests, backing off on 429 responses:
// https://scryfall.com/docs/api/rate-limits
const MIN_INTERVAL_MS = 100
const MAX_RETRIES = 2
const DEFAULT_RETRY_DELAY_MS = 1000
/** Longer waits aren't worth holding a web request open for; the user is asked to retry. */
const MAX_RETRY_DELAY_MS = 10_000

export interface ScryfallClient {
  getJson<T>(url: string): Promise<T | null>
  postJson<T>(url: string, body: unknown): Promise<T | null>
}

export interface ScryfallClientOptions {
  fetch?: typeof fetch
  sleep?: (ms: number) => Promise<void>
  now?: () => number
  minIntervalMs?: number
}

/** How long a 429 response asks us to wait (its Retry-After header, in seconds). */
function retryDelayMs(response: Response): number {
  const seconds = Number(response.headers.get('Retry-After'))
  return seconds > 0 ? seconds * 1000 : DEFAULT_RETRY_DELAY_MS
}

/**
 * Creates functions that call Scryfall and return the JSON body: null on 404, an error on other
 * failures. Requests are spaced out to stay under Scryfall's rate limit, and a 429 is retried
 * after the delay it asks for (or fails with a message that is safe to show when that is long).
 */
export function createScryfallClient({
  fetch: fetchFn = fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = Date.now,
  minIntervalMs = MIN_INTERVAL_MS
}: ScryfallClientOptions = {}): ScryfallClient {
  let nextSlot = 0

  // Slots are claimed before waiting, so concurrent callers queue up behind each other.
  async function waitForSlot(): Promise<void> {
    const slot = Math.max(now(), nextSlot)
    nextSlot = slot + minIntervalMs
    if (slot > now()) await sleep(slot - now())
  }

  async function send<T>(url: string, init: RequestInit): Promise<T | null> {
    for (let attempt = 0; ; attempt++) {
      await waitForSlot()
      const response = await fetchFn(url, init)
      if (response.status === 404) return null
      if (response.status === 429) {
        const delay = retryDelayMs(response)
        if (attempt >= MAX_RETRIES || delay > MAX_RETRY_DELAY_MS) {
          throw new HttpError(
            503,
            'Scryfall is limiting requests right now. Try again in a minute.'
          )
        }
        await sleep(delay)
        continue
      }
      if (!response.ok) {
        throw new Error(`Scryfall request failed (${response.status}): ${url}`)
      }
      return (await response.json()) as T
    }
  }

  return {
    getJson: <T>(url: string) => send<T>(url, { headers: SCRYFALL_HEADERS }),
    postJson: <T>(url: string, body: unknown) =>
      send<T>(url, {
        method: 'POST',
        headers: { ...SCRYFALL_HEADERS, 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
  }
}

/** Shared by every caller, so they all take turns under the same rate limit. */
export const scryfall = createScryfallClient()

/** Downloads a card image from Scryfall's image server, which has no rate limit. */
export async function downloadScryfallImage(
  url: string,
  fetchFn: typeof fetch = fetch
): Promise<Uint8Array> {
  const response = await fetchFn(url, { headers: { 'User-Agent': SCRYFALL_HEADERS['User-Agent'] } })
  if (!response.ok) throw new Error(`Image download failed (${response.status}): ${url}`)
  return new Uint8Array(await response.arrayBuffer())
}

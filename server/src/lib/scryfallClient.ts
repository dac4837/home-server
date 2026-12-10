// Scryfall asks clients to identify themselves: https://scryfall.com/docs/api#required-headers
const HEADERS = {
  'User-Agent': 'home-server/2.0',
  Accept: 'application/json'
}

/** GET a Scryfall URL as JSON. Resolves null on 404, throws on other failures. */
export async function getScryfallJson<T>(url: string): Promise<T | null> {
  const response = await fetch(url, { headers: HEADERS })
  if (response.status === 404) return null
  if (!response.ok) {
    throw new Error(`Scryfall request failed (${response.status}): ${url}`)
  }
  return (await response.json()) as T
}

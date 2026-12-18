import { describe, expect, it, vi } from 'vitest'
import type { ScryfallCard } from '@home/shared'
import type { ScryfallClient } from '../lib/scryfallClient.ts'
import { createCardImageStore } from './cardImages.ts'
import type { ObjectStore } from './objectStore.ts'

const SHOCK = 'f9b2ff2a-6dfe-4635-8da2-22d525e82b94'
const SHOCK_IMAGE = `https://cards.scryfall.io/normal/front/f/9/${SHOCK}.jpg?1783946552`

/** An in-memory bucket. */
function fakeBucket(keys: string[] = []) {
  const stored = new Set(keys)
  return {
    has: vi.fn(async (key: string) => stored.has(key)),
    put: vi.fn(async (key: string) => void stored.add(key)),
    listKeys: vi.fn(async () => [...stored]),
    signedUrl: vi.fn(async (key: string, seconds: number) => `https://r2/${key}?ttl=${seconds}`)
  } satisfies ObjectStore
}

function setup(bucket = fakeBucket(), cards: ScryfallCard[] = []) {
  const scryfall = {
    getJson: vi.fn(async (url: string) => cards.find((card) => url.endsWith(card.id)) ?? null),
    postJson: vi.fn()
  }
  const fetchFn = vi.fn<typeof fetch>(async () => new Response('jpeg bytes'))
  const store = createCardImageStore({
    bucket,
    scryfall: scryfall as unknown as ScryfallClient,
    fetch: fetchFn
  })
  return { store, bucket, scryfall, fetchFn }
}

describe('createCardImageStore', () => {
  it('links to images the bucket already has, checking the bucket only once', async () => {
    const { store, bucket, scryfall } = setup(fakeBucket([`normal/front/${SHOCK}.jpg`]))

    expect(await store.linkFor(SHOCK, 'front')).toBe(
      `https://r2/normal/front/${SHOCK}.jpg?ttl=86400`
    )
    await store.linkFor(SHOCK, 'front')

    expect(bucket.has).toHaveBeenCalledOnce()
    expect(scryfall.getJson).not.toHaveBeenCalled()
  })

  it("copies Scryfall's normal image into the bucket first", async () => {
    const shock: ScryfallCard = { id: SHOCK, name: 'Shock', image_uris: { normal: SHOCK_IMAGE } }
    const { store, bucket, scryfall, fetchFn } = setup(fakeBucket(), [shock])

    expect(await store.linkFor(SHOCK, 'front')).toContain(`normal/front/${SHOCK}.jpg`)

    expect(scryfall.getJson).toHaveBeenCalledWith(`https://api.scryfall.com/cards/${SHOCK}`)
    expect(fetchFn.mock.calls[0]![0]).toBe(SHOCK_IMAGE)
    expect(bucket.put).toHaveBeenCalledWith(
      `normal/front/${SHOCK}.jpg`,
      new TextEncoder().encode('jpeg bytes'),
      'image/jpeg'
    )
  })

  it('returns null for unknown cards and missing backs, and asks again next time', async () => {
    const shock: ScryfallCard = { id: SHOCK, name: 'Shock', image_uris: { normal: SHOCK_IMAGE } }
    const { store, bucket, scryfall } = setup(fakeBucket(), [shock])

    expect(await store.linkFor(SHOCK, 'back')).toBeNull()
    expect(await store.linkFor('00000000-0000-0000-0000-000000000000', 'front')).toBeNull()
    expect(await store.linkFor(SHOCK, 'back')).toBeNull()

    expect(scryfall.getJson).toHaveBeenCalledTimes(3)
    expect(bucket.put).not.toHaveBeenCalled()
  })

  it('retries after a failed upload', async () => {
    const shock: ScryfallCard = { id: SHOCK, name: 'Shock', image_uris: { normal: SHOCK_IMAGE } }
    const { store, fetchFn } = setup(fakeBucket(), [shock])
    fetchFn.mockResolvedValueOnce(new Response(null, { status: 500 }))

    await expect(store.linkFor(SHOCK, 'front')).rejects.toThrow('500')
    expect(await store.linkFor(SHOCK, 'front')).toContain(SHOCK)
  })
})

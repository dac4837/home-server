import { describe, expect, it, vi } from 'vitest'
import type { ScryfallCard } from '@home/shared'
import type { ScryfallClient } from '../lib/scryfallClient.ts'
import { cardImageKey, createCardImageStore, parseCardImageKey } from './cardImages.ts'
import type { ObjectStore } from './objectStore.ts'

const SHOCK = 'f9b2ff2a-6dfe-4635-8da2-22d525e82b94'
const SHOCK_IMAGE = `https://cards.scryfall.io/normal/front/f/9/${SHOCK}.jpg?1783946552`
const FRONT_KEY = `normal/front/${SHOCK}.jpg`
const LOW_RES_KEY = `lowres/normal/front/${SHOCK}.jpg`

const shock = (image_status = 'highres_scan'): ScryfallCard => ({
  id: SHOCK,
  name: 'Shock',
  image_status,
  image_uris: { normal: SHOCK_IMAGE }
})

/** An in-memory bucket. */
function fakeBucket(keys: string[] = []) {
  const stored = new Set(keys)
  return {
    stored,
    has: vi.fn(async (key: string) => stored.has(key)),
    put: vi.fn(async (key: string) => void stored.add(key)),
    delete: vi.fn(async (key: string) => void stored.delete(key)),
    listKeys: vi.fn(async () => [...stored]),
    signedUrl: vi.fn(async (key: string, seconds: number) => `https://r2/${key}?ttl=${seconds}`)
  } satisfies ObjectStore & { stored: Set<string> }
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

describe('card image keys', () => {
  it('keeps low-resolution copies under their own prefix', () => {
    expect(cardImageKey(SHOCK, 'front')).toBe(FRONT_KEY)
    expect(cardImageKey(SHOCK, 'back', true)).toBe(`lowres/normal/back/${SHOCK}.jpg`)
  })

  it('reads the id and side back from either kind of key', () => {
    expect(parseCardImageKey(FRONT_KEY)).toEqual({ id: SHOCK, side: 'front' })
    expect(parseCardImageKey(`lowres/normal/back/${SHOCK}.jpg`)).toEqual({
      id: SHOCK,
      side: 'back'
    })
    expect(parseCardImageKey('normal/front/not-an-id.jpg')).toBeNull()
    expect(parseCardImageKey('files/secret.pdf')).toBeNull()
  })
})

describe('createCardImageStore', () => {
  it('links to images the bucket already has, checking the bucket only once', async () => {
    const { store, bucket, scryfall } = setup(fakeBucket([FRONT_KEY]))

    expect(await store.linkFor(SHOCK, 'front')).toBe(`https://r2/${FRONT_KEY}?ttl=86400`)
    await store.linkFor(SHOCK, 'front')

    expect(bucket.has).toHaveBeenCalledOnce()
    expect(scryfall.getJson).not.toHaveBeenCalled()
  })

  it("copies Scryfall's normal image into the bucket first", async () => {
    const { store, bucket, scryfall, fetchFn } = setup(fakeBucket(), [shock()])

    expect(await store.linkFor(SHOCK, 'front')).toContain(FRONT_KEY)

    expect(scryfall.getJson).toHaveBeenCalledWith(`https://api.scryfall.com/cards/${SHOCK}`)
    expect(fetchFn.mock.calls[0]![0]).toBe(SHOCK_IMAGE)
    expect(bucket.put).toHaveBeenCalledWith(
      FRONT_KEY,
      new TextEncoder().encode('jpeg bytes'),
      'image/jpeg'
    )
  })

  it('keeps low-res scans apart until a high-res copy exists', async () => {
    const { store, bucket } = setup(fakeBucket(), [shock('lowres')])

    expect(await store.linkFor(SHOCK, 'front')).toContain(LOW_RES_KEY)
    expect(bucket.stored).toEqual(new Set([LOW_RES_KEY]))
    expect(await store.linkFor(SHOCK, 'front')).toContain(LOW_RES_KEY)
    expect(bucket.put).toHaveBeenCalledOnce()

    // what `npm run sync-cards` does once Scryfall has a better scan
    bucket.stored.delete(LOW_RES_KEY)
    bucket.stored.add(FRONT_KEY)
    expect(await store.linkFor(SHOCK, 'front')).toContain(FRONT_KEY)
  })

  it('returns null for unknown cards and missing backs, and asks again next time', async () => {
    const { store, bucket, scryfall } = setup(fakeBucket(), [shock()])

    expect(await store.linkFor(SHOCK, 'back')).toBeNull()
    expect(await store.linkFor('00000000-0000-0000-0000-000000000000', 'front')).toBeNull()
    expect(await store.linkFor(SHOCK, 'back')).toBeNull()

    expect(scryfall.getJson).toHaveBeenCalledTimes(3)
    expect(bucket.put).not.toHaveBeenCalled()
  })

  it('retries after a failed upload', async () => {
    const { store, fetchFn } = setup(fakeBucket(), [shock()])
    fetchFn.mockResolvedValueOnce(new Response(null, { status: 500 }))

    await expect(store.linkFor(SHOCK, 'front')).rejects.toThrow('500')
    expect(await store.linkFor(SHOCK, 'front')).toContain(SHOCK)
  })
})

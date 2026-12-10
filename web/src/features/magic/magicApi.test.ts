import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchPrintings } from './magicApi.ts'

const page = (body: object) => new Response(JSON.stringify(body), { status: 200 })

afterEach(() => vi.unstubAllGlobals())

describe('searchPrintings', () => {
  it('follows next_page until has_more is false', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        page({ data: [{ name: 'Island' }], has_more: true, next_page: 'https://next/2' })
      )
      .mockResolvedValueOnce(page({ data: [{ name: 'Island' }, { name: 'Island' }] }))
    vi.stubGlobal('fetch', fetch)
    const signal = new AbortController().signal

    const printings = await searchPrintings('Island', signal)

    expect(printings).toHaveLength(3)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch).toHaveBeenLastCalledWith('https://next/2', { signal })
  })

  it('returns nothing when Scryfall has no match', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 404 })))
    expect(await searchPrintings('Not a card')).toEqual([])
  })
})

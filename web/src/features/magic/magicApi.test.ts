import { afterEach, describe, expect, it, vi } from 'vitest'
import { deckFromPastedList, searchPrintings } from './magicApi.ts'

const page = (body: object) => new Response(JSON.stringify(body), { status: 200 })

afterEach(() => vi.unstubAllGlobals())

describe('deckFromPastedList', () => {
  it('posts the list as JSON', async () => {
    const body = { message: '', deck: null }
    const fetch = vi.fn().mockResolvedValue(page(body))
    vi.stubGlobal('fetch', fetch)

    expect(await deckFromPastedList('4 Shock')).toEqual(body)
    expect(fetch).toHaveBeenCalledWith('/api/magic/deck-from-list', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ list: '4 Shock' })
    })
  })
})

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

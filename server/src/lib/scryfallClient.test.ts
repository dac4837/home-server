import { describe, expect, it, vi } from 'vitest'
import { createScryfallClient } from './scryfallClient.ts'

const ok = (body: object) => new Response(JSON.stringify(body), { status: 200 })
const status = (code: number, headers?: Record<string, string>) =>
  new Response(null, { status: code, headers })

/** A client on a fake clock: sleeping just moves the clock forward. */
function setup(responses: Response[]) {
  let clock = 1_000
  const calls: number[] = []
  const fetch = vi.fn(async () => {
    calls.push(clock)
    return responses.shift() ?? ok({})
  })
  const sleep = vi.fn(async (ms: number) => {
    clock += ms
  })
  const client = createScryfallClient({
    fetch: fetch as typeof globalThis.fetch,
    sleep,
    now: () => clock
  })
  return { get: client.getJson, post: client.postJson, fetch, sleep, calls }
}

describe('createScryfallClient', () => {
  it('sends the required headers and returns the JSON body', async () => {
    const { get, fetch } = setup([ok({ name: 'Shock' })])

    expect(await get('https://api.scryfall.com/x')).toEqual({ name: 'Shock' })
    expect(fetch).toHaveBeenCalledWith('https://api.scryfall.com/x', {
      headers: expect.objectContaining({ 'User-Agent': expect.any(String) })
    })
  })

  it('spaces requests at least 100 ms apart', async () => {
    const { get, calls } = setup([])

    await get('a')
    await get('b')
    await get('c')

    expect(calls[1]! - calls[0]!).toBeGreaterThanOrEqual(100)
    expect(calls[2]! - calls[1]!).toBeGreaterThanOrEqual(100)
  })

  it('queues requests made at the same time', async () => {
    const { get, fetch, sleep } = setup([])

    await Promise.all([get('a'), get('b'), get('c')])

    // the first goes straight away; the others each wait for their own 100 ms slot
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(sleep.mock.calls).toEqual([[100], [100]])
  })

  it('waits for Retry-After on a 429 and tries again', async () => {
    const { get, fetch, sleep } = setup([
      status(429, { 'Retry-After': '2' }),
      ok({ name: 'Shock' })
    ])

    expect(await get('a')).toEqual({ name: 'Shock' })
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(sleep).toHaveBeenCalledWith(2000)
  })

  it('uses a default delay when Retry-After is missing', async () => {
    const { get, sleep } = setup([status(429), ok({})])

    await get('a')

    expect(sleep).toHaveBeenCalledWith(1000)
  })

  it('does not wait out a long Retry-After; it asks the user to try again', async () => {
    const { get, fetch } = setup([status(429, { 'Retry-After': '35' }), ok({})])

    await expect(get('a')).rejects.toMatchObject({
      status: 503,
      message: expect.stringContaining('Try again in a minute')
    })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('gives up after repeated 429s', async () => {
    const { get, fetch } = setup([status(429), status(429), status(429), ok({})])

    await expect(get('a')).rejects.toMatchObject({ status: 503 })
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('posts a JSON body', async () => {
    const { post, fetch } = setup([ok({ data: [] })])

    expect(await post('https://api.scryfall.com/cards/collection', { identifiers: [] })).toEqual({
      data: []
    })
    expect(fetch).toHaveBeenCalledWith('https://api.scryfall.com/cards/collection', {
      method: 'POST',
      headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ identifiers: [] })
    })
  })

  it('returns null on 404 and does not retry other errors', async () => {
    expect(await setup([status(404)]).get('a')).toBeNull()

    const failing = setup([status(500), ok({})])
    await expect(failing.get('a')).rejects.toThrow('(500)')
    expect(failing.fetch).toHaveBeenCalledTimes(1)
  })
})

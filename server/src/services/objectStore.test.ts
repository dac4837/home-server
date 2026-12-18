import { describe, expect, it, vi } from 'vitest'
import { createR2ObjectStore, xmlValues } from './objectStore.ts'

const options = {
  accountId: 'acct',
  bucket: 'home-magic',
  accessKeyId: 'AKID',
  secretAccessKey: 'secret'
}

/** A fake fetch that answers each request in turn and records them. */
function fakeFetch(...responses: Response[]) {
  return vi.fn<typeof fetch>(async () => responses.shift() ?? new Response(null, { status: 500 }))
}

const requestAt = (fetchFn: ReturnType<typeof fakeFetch>, call: number) =>
  fetchFn.mock.calls[call]![0] as Request

describe('createR2ObjectStore', () => {
  it('signs requests to the bucket and checks whether objects exist', async () => {
    const fetchFn = fakeFetch(
      new Response(null, { status: 200 }),
      new Response(null, { status: 404 })
    )
    const store = createR2ObjectStore(options, fetchFn)

    expect(await store.has('normal/front/a b.jpg')).toBe(true)
    expect(await store.has('normal/front/missing.jpg')).toBe(false)

    const request = requestAt(fetchFn, 0)
    expect(request.method).toBe('HEAD')
    expect(request.url).toBe(
      'https://acct.r2.cloudflarestorage.com/home-magic/normal/front/a%20b.jpg'
    )
    expect(request.headers.get('Authorization')).toContain('Credential=AKID/')
  })

  it('throws on unexpected responses', async () => {
    const store = createR2ObjectStore(options, fakeFetch(new Response('nope', { status: 403 })))
    await expect(store.has('x')).rejects.toThrow('403')
  })

  it('uploads with a content type', async () => {
    const fetchFn = fakeFetch(new Response(null, { status: 200 }))
    await createR2ObjectStore(options, fetchFn).put('k.jpg', new Uint8Array([1, 2]), 'image/jpeg')

    const request = requestAt(fetchFn, 0)
    expect(request.method).toBe('PUT')
    expect(request.headers.get('Content-Type')).toBe('image/jpeg')
    expect(new Uint8Array(await request.arrayBuffer())).toEqual(new Uint8Array([1, 2]))
  })

  it('deletes objects, treating a missing one as already gone', async () => {
    const fetchFn = fakeFetch(
      new Response(null, { status: 204 }),
      new Response(null, { status: 404 }),
      new Response('nope', { status: 403 })
    )
    const store = createR2ObjectStore(options, fetchFn)

    await store.delete('lowres/k.jpg')
    await store.delete('gone.jpg')
    await expect(store.delete('x')).rejects.toThrow('403')
    expect(requestAt(fetchFn, 0).method).toBe('DELETE')
  })

  it('lists keys across pages', async () => {
    const page = (keys: string[], next?: string) =>
      new Response(
        `<ListBucketResult>${keys.map((key) => `<Contents><Key>${key}</Key></Contents>`).join('')}` +
          `<IsTruncated>${Boolean(next)}</IsTruncated>` +
          (next ? `<NextContinuationToken>${next}</NextContinuationToken>` : '') +
          '</ListBucketResult>'
      )
    const fetchFn = fakeFetch(page(['normal/a.jpg'], 'tok/1='), page(['normal/b.jpg']))

    const keys = await createR2ObjectStore(options, fetchFn).listKeys('normal/')

    expect(keys).toEqual(['normal/a.jpg', 'normal/b.jpg'])
    const second = new URL(requestAt(fetchFn, 1).url)
    expect(second.searchParams.get('prefix')).toBe('normal/')
    expect(second.searchParams.get('continuation-token')).toBe('tok/1=')
  })

  it('makes links that expire', async () => {
    const link = new URL(await createR2ObjectStore(options, fakeFetch()).signedUrl('k.jpg', 600))

    expect(link.origin + link.pathname).toBe(
      'https://acct.r2.cloudflarestorage.com/home-magic/k.jpg'
    )
    expect(link.searchParams.get('X-Amz-Expires')).toBe('600')
    expect(link.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('xmlValues', () => {
  it('reads every matching element and decodes entities', () => {
    expect(xmlValues('<a><Key>x &amp; y</Key><Key>z</Key></a>', 'Key')).toEqual(['x & y', 'z'])
    expect(xmlValues('<a/>', 'Key')).toEqual([])
  })
})

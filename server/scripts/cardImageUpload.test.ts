import { describe, expect, it, vi } from 'vitest'
import type { ScryfallCard } from '@home/shared'
import type { ObjectStore } from '../src/services/objectStore.ts'
import { imagesToUpload, uploadImages } from './cardImageUpload.ts'

const card = (overrides: Partial<ScryfallCard>): ScryfallCard => ({
  id: 'id',
  name: 'Card',
  image_status: 'highres_scan',
  image_uris: { normal: 'card.jpg' },
  ...overrides
})

describe('imagesToUpload', () => {
  it('lists both sides of double-faced cards, skipping what the bucket has', () => {
    const dfc = card({
      id: 'dfc',
      image_uris: undefined,
      card_faces: [
        { name: 'Front', image_uris: { normal: 'front.jpg' } },
        { name: 'Back', image_uris: { normal: 'back.jpg' } }
      ]
    })
    const uploads = imagesToUpload(
      [card({ id: 'shock', image_uris: { normal: 'shock.jpg' } }), dfc],
      new Set(['normal/front/shock.jpg'])
    )
    expect(uploads).toEqual([
      { key: 'normal/front/dfc.jpg', url: 'front.jpg' },
      { key: 'normal/back/dfc.jpg', url: 'back.jpg' }
    ])
  })

  it('leaves low-resolution scans for a later run', () => {
    expect(imagesToUpload([card({ image_status: 'lowres' })], new Set())).toEqual([])
  })
})

describe('uploadImages', () => {
  it('uploads every image and carries on after a failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const put = vi.fn<ObjectStore['put']>(async () => {})
    const bucket = { put } as unknown as ObjectStore
    const download = vi.fn(async (url: string) => {
      if (url === 'bad.jpg') throw new Error('404')
      return new TextEncoder().encode(url)
    })

    const result = await uploadImages(
      [
        { key: 'a', url: 'a.jpg' },
        { key: 'bad', url: 'bad.jpg' },
        { key: 'b', url: 'b.jpg' }
      ],
      bucket,
      download,
      2
    )

    expect(result).toEqual({ uploaded: 2, failed: 1 })
    expect(put.mock.calls.map(([key]) => key).sort()).toEqual(['a', 'b'])
    expect(put).toHaveBeenCalledWith('a', new TextEncoder().encode('a.jpg'), 'image/jpeg')
  })
})

import { describe, expect, it } from 'vitest'
import { getImageMimeType } from './images.ts'

describe('getImageMimeType', () => {
  it('uses the file extension first', () => {
    expect(getImageMimeType('card.HEIC', 'application/octet-stream')).toBe('image/heic')
  })

  it('falls back to a supported reported type', () => {
    expect(getImageMimeType('blob', 'image/png')).toBe('image/png')
  })

  it('rejects non-images', () => {
    expect(getImageMimeType('notes.txt', 'text/plain')).toBeNull()
  })
})

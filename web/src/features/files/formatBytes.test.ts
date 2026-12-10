import { describe, expect, it } from 'vitest'
import { formatBytes } from './formatBytes.ts'

describe('formatBytes', () => {
  it.each([
    [0, '0 B'],
    [1023, '1023 B'],
    [1536, '1.5 KB'],
    [15 * 1024 * 1024, '15 MB'],
    [3.25 * 1024 ** 3, '3.3 GB']
  ])('formats %d as %s', (bytes, expected) => {
    expect(formatBytes(bytes)).toBe(expected)
  })
})

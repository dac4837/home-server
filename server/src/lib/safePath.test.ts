import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { isSafeFileName, resolveInside } from './safePath.ts'

describe('isSafeFileName', () => {
  it.each(['report.pdf', 'my file (1).txt', 'masterchef.mkv'])('accepts %s', (name) => {
    expect(isSafeFileName(name)).toBe(true)
  })

  it.each(['', '..', '.env', '../secret', 'a/b.txt', 'a\\b.txt', 'nul\0.txt', 42, undefined])(
    'rejects %j',
    (name) => {
      expect(isSafeFileName(name)).toBe(false)
    }
  )
})

describe('resolveInside', () => {
  it('returns the absolute path inside the directory', () => {
    expect(resolveInside('/data/files', 'a.txt')).toBe(path.resolve('/data/files/a.txt'))
  })

  it('returns null for traversal attempts', () => {
    expect(resolveInside('/data/files', '../a.txt')).toBeNull()
    expect(resolveInside('/data/files', '/etc/passwd')).toBeNull()
  })
})

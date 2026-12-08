import { describe, expect, it, vi } from 'vitest'
import { parseRedirects } from './redirects.ts'

describe('parseRedirects', () => {
  it('keeps valid http(s) redirects and skips the rest', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const redirects = parseRedirects([
      { path: 'google', url: 'https://google.com' },
      { path: 'bad/path', url: 'https://example.com' },
      { path: 'js', url: 'javascript:alert(1)' },
      { path: 'missing' }
    ])
    expect([...redirects]).toEqual([['google', 'https://google.com']])
  })

  it('ignores a file that is not an array', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(parseRedirects({ path: 'x' }).size).toBe(0)
  })
})

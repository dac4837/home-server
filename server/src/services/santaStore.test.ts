import fs from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { makeTempDir } from '../test-utils.ts'
import {
  InvalidElfStateError,
  createSantaStore,
  isValidElfId,
  parseWishList
} from './santaStore.ts'

async function setup(elves: object[]) {
  const dir = await makeTempDir()
  await fs.writeFile(path.join(dir, 'elves.json'), JSON.stringify(elves))
  return { dir, store: createSantaStore(dir) }
}

describe('isValidElfId', () => {
  it('only allows simple ids', () => {
    expect(isValidElfId('dc3')).toBe(true)
    expect(isValidElfId('../../package')).toBe(false)
  })
})

describe('parseWishList', () => {
  const item = { id: 'a', link: 'https://example.com/socks', notes: 'blue' }

  it('accepts a valid list and keeps only the known fields', () => {
    expect(parseWishList([item, { id: 'b', link: 'http://example.com', extra: 1 }])).toEqual([
      item,
      { id: 'b', link: 'http://example.com' }
    ])
    expect(parseWishList([])).toEqual([])
  })

  it('accepts plain product names as well as links', () => {
    expect(parseWishList([{ id: 'a', link: '  Blue socks, size 10 ' }])).toEqual([
      { id: 'a', link: 'Blue socks, size 10' }
    ])
    expect(parseWishList([{ id: 'a', link: 'Note: any colour' }])).not.toBeNull()
  })

  it('rejects empty names', () => {
    expect(parseWishList([{ id: 'a', link: '' }])).toBeNull()
    expect(parseWishList([{ id: 'a', link: '   ' }])).toBeNull()
  })

  it('rejects script schemes, even when disguised with whitespace or case', () => {
    for (const link of [
      'JavaScript:alert(1)',
      ' java\tscript:alert(1)',
      '\u00a0javascript:alert(1)',
      'data:text/html,hi'
    ]) {
      expect(parseWishList([{ id: 'a', link }])).toBeNull()
    }
  })

  it('rejects non-arrays, oversized lists and incomplete items', () => {
    expect(parseWishList({})).toBeNull()
    expect(parseWishList(Array.from({ length: 101 }, () => item))).toBeNull()
    expect(parseWishList([{ link: 'https://example.com' }])).toBeNull()
    expect(parseWishList([{ id: 'x' }])).toBeNull()
    expect(parseWishList([{ id: 'x', link: 'https://example.com', notes: 5 }])).toBeNull()
    expect(
      parseWishList([{ id: 'x', link: 'https://example.com', notes: 'n'.repeat(2001) }])
    ).toBeNull()
    expect(parseWishList([null])).toBeNull()
  })
})

describe('createSantaStore', () => {
  it('returns the elf with both wish lists', async () => {
    const { dir, store } = await setup([
      { id: 'dc3', name: 'David', santaTo: 'Pearl' },
      { id: 'Pearl', name: 'Pearly', santaTo: 'dc3' }
    ])
    await fs.writeFile(
      path.join(dir, 'pearl.json'),
      JSON.stringify([{ id: 'a', link: 'https://example.com/socks' }])
    )

    expect(await store.getElf('dc3')).toEqual({
      name: 'David',
      list: [],
      santaToObject: { name: 'Pearly', list: [{ id: 'a', link: 'https://example.com/socks' }] }
    })
  })

  it('does not expose ids, tokens, exclusions or assignments', async () => {
    const { store } = await setup([
      { id: 'dc3', name: 'David', santaTo: 'pearl', excludes: ['pearl'], token: 'secret-token' },
      { id: 'pearl', name: 'Pearly', santaTo: 'dc3', excludes: ['dc3'] }
    ])

    const json = JSON.stringify(await store.getElf('secret-token'))

    for (const hidden of ['excludes', 'santaTo"', 'secret-token', 'dc3', 'token']) {
      expect(json).not.toContain(hidden)
    }
  })

  it('drops invalid stored items when reading', async () => {
    const { dir, store } = await setup([{ id: 'dc3', name: 'David', santaTo: 'dc3' }])
    const good = { id: 'a', link: 'https://example.com' }
    await fs.writeFile(
      path.join(dir, 'dc3.json'),
      JSON.stringify([good, { id: 'b', link: 'javascript:alert(1)' }, 'junk'])
    )

    expect(await store.getList('dc3')).toEqual([good])
    expect((await store.getElf('dc3'))?.list).toEqual([good])
  })

  it('matches legacy ids ignoring case, but tokens exactly', async () => {
    const { dir, store } = await setup([
      { id: 'Pearl', name: 'Pearly', santaTo: 'Pearl' },
      { id: 'dc3', name: 'David', santaTo: 'Pearl', token: 'AbC_123' }
    ])
    const list = [{ id: 'a', link: 'https://example.com' }]

    expect(await store.saveList('pearl', list)).toBe(true)
    expect(JSON.parse(await fs.readFile(path.join(dir, 'pearl.json'), 'utf8'))).toEqual(list)
    expect(await store.getList('PEARL')).toEqual(list)
    expect(await store.getElf('pearl')).toMatchObject({ name: 'Pearly' })

    expect(await store.getElf('abc_123')).toBeNull()
    expect(await store.saveList('abc_123', list)).toBe(false)
    expect(await store.getElf('AbC_123')).toMatchObject({ name: 'David' })
  })

  it('looks elves up by token when they have one, and by id otherwise', async () => {
    const { dir, store } = await setup([
      { id: 'dc3', name: 'David', santaTo: 'pearl', token: 'tok_123' },
      { id: 'pearl', name: 'Pearly', santaTo: 'dc3' }
    ])

    expect(await store.getElf('tok_123')).toMatchObject({ name: 'David' })
    expect(await store.getElf('dc3')).toBeNull()
    expect(await store.getElf('pearl')).toMatchObject({ name: 'Pearly' })

    const list = [{ id: 'a', link: 'https://example.com' }]
    expect(await store.saveList('dc3', list)).toBe(false)
    expect(await store.saveList('tok_123', list)).toBe(true)
    expect(JSON.parse(await fs.readFile(path.join(dir, 'dc3.json'), 'utf8'))).toEqual(list)
    expect(await store.getList('dc3')).toEqual([])
    expect(await store.getList('tok_123')).toEqual(list)
  })

  it('returns null for unknown elves and throws for broken pairings', async () => {
    const { store } = await setup([{ id: 'dc3', name: 'David', santaTo: 'ghost' }])
    expect(await store.getElf('nobody')).toBeNull()
    await expect(store.getElf('dc3')).rejects.toBeInstanceOf(InvalidElfStateError)
  })

  it('saves lists for known elves only', async () => {
    const { dir, store } = await setup([{ id: 'dc3', name: 'David', santaTo: 'dc3' }])

    const list = [{ id: 'a', link: 'https://example.com' }]

    expect(await store.saveList('dc3', list)).toBe(true)
    expect(await store.saveList('stranger', [])).toBe(false)
    expect(JSON.parse(await fs.readFile(path.join(dir, 'dc3.json'), 'utf8'))).toEqual(list)
    expect(await store.getList('dc3')).toEqual(list)
  })
})

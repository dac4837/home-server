import fs from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { makeTempDir } from '../test-utils.ts'
import { InvalidElfStateError, createSantaStore, isValidElfId } from './santaStore.ts'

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

describe('createSantaStore', () => {
  it('returns the elf with both wish lists', async () => {
    const { dir, store } = await setup([
      { id: 'dc3', name: 'David', santaTo: 'Pearl' },
      { id: 'Pearl', name: 'Pearly', santaTo: 'dc3' }
    ])
    await fs.writeFile(path.join(dir, 'pearl.json'), JSON.stringify([{ id: 1, name: 'Socks' }]))

    const elf = await store.getElf('dc3')

    expect(elf?.list).toEqual([])
    expect(elf?.santaToObject).toMatchObject({ name: 'Pearly', list: [{ id: 1, name: 'Socks' }] })
  })

  it('returns null for unknown elves and throws for broken pairings', async () => {
    const { store } = await setup([{ id: 'dc3', name: 'David', santaTo: 'ghost' }])
    expect(await store.getElf('nobody')).toBeNull()
    await expect(store.getElf('dc3')).rejects.toBeInstanceOf(InvalidElfStateError)
  })

  it('saves lists for known elves only', async () => {
    const { dir, store } = await setup([{ id: 'dc3', name: 'David', santaTo: 'dc3' }])

    expect(await store.saveList('dc3', [{ id: 1 }])).toBe(true)
    expect(await store.saveList('stranger', [])).toBe(false)
    expect(JSON.parse(await fs.readFile(path.join(dir, 'dc3.json'), 'utf8'))).toEqual([{ id: 1 }])
    expect(await store.getList('dc3')).toEqual([{ id: 1 }])
  })
})

import fs from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { makeTempDir } from '../test-utils.ts'
import { createLocalFileStore } from './fileStore.ts'

describe('createLocalFileStore', () => {
  it('lists visible top-level files sorted by name', async () => {
    const dir = await makeTempDir()
    await fs.writeFile(path.join(dir, 'b.txt'), 'bb')
    await fs.writeFile(path.join(dir, 'a.txt'), 'a')
    await fs.writeFile(path.join(dir, '.hidden'), 'x')
    await fs.mkdir(path.join(dir, 'folder'))

    const files = await createLocalFileStore(dir).list()

    expect(files.map(({ name, size }) => ({ name, size }))).toEqual([
      { name: 'a.txt', size: 1 },
      { name: 'b.txt', size: 2 }
    ])
  })

  it('returns an empty list when the directory is missing', async () => {
    const dir = await makeTempDir()
    expect(await createLocalFileStore(path.join(dir, 'missing')).list()).toEqual([])
  })

  it('locates existing files only', async () => {
    const dir = await makeTempDir()
    await fs.writeFile(path.join(dir, 'a.txt'), 'a')
    await fs.mkdir(path.join(dir, 'folder'))
    const store = createLocalFileStore(dir)

    expect(await store.locate('a.txt')).toBe(path.join(dir, 'a.txt'))
    expect(await store.locate('missing.txt')).toBeNull()
    expect(await store.locate('folder')).toBeNull()
    expect(await store.locate('../a.txt')).toBeNull()
  })
  it('does not locate symlinks', async () => {
    const dir = await makeTempDir()
    const outside = await makeTempDir()
    await fs.writeFile(path.join(outside, 'secret.txt'), 'secret')
    await fs.symlink(path.join(outside, 'secret.txt'), path.join(dir, 'link.txt'))

    expect(await createLocalFileStore(dir).locate('link.txt')).toBeNull()
  })
})

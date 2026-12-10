import fs from 'node:fs/promises'
import path from 'node:path'
import { readJsonFile } from '../lib/jsonFile.ts'

// Storage for the yearly secret-santa app (separate repo; its build is served from santa-client/).

export interface Elf {
  id: string
  name: string
  santaTo?: string
  [key: string]: unknown
}

export type WishList = unknown[]

export interface ElfWithLists extends Elf {
  list: WishList
  santaToObject: Elf & { list: WishList }
}

const ELF_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

export function isValidElfId(id: string): boolean {
  return ELF_ID_PATTERN.test(id)
}

export class InvalidElfStateError extends Error {}

export interface SantaStore {
  /** The elf plus who they're buying for, each with their wish list; null if unknown. */
  getElf(id: string): Promise<ElfWithLists | null>
  getList(id: string): Promise<WishList>
  /** Saves a wish list; returns false if the elf does not exist. */
  saveList(id: string, list: WishList): Promise<boolean>
}

export function createSantaStore(dir: string): SantaStore {
  const listPath = (id: string) => path.join(dir, `${id.toLowerCase()}.json`)
  const readElves = () => readJsonFile<Elf[]>(path.join(dir, 'elves.json'), [])

  async function getList(id: string): Promise<WishList> {
    if (!isValidElfId(id)) return []
    try {
      return await readJsonFile<WishList>(listPath(id), [])
    } catch {
      return []
    }
  }

  return {
    getList,

    async getElf(id) {
      const elves = await readElves()
      const elf = elves.find((e) => e.id === id)
      if (!elf) return null

      const santaTo = elves.find((e) => e.id === elf.santaTo)
      if (!santaTo) throw new InvalidElfStateError(`Elf ${id} has no valid santaTo`)

      return {
        ...elf,
        list: await getList(elf.id),
        santaToObject: { ...santaTo, list: await getList(santaTo.id) }
      }
    },

    async saveList(id, list) {
      const elves = await readElves()
      if (!isValidElfId(id) || !elves.some((e) => e.id.toLowerCase() === id.toLowerCase())) {
        return false
      }
      await fs.writeFile(listPath(id), JSON.stringify(list))
      return true
    }
  }
}

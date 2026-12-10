import fs from 'node:fs/promises'
import path from 'node:path'
import { readJsonFile } from '../lib/jsonFile.ts'
import { settings } from '../config.ts'

// Storage for the yearly secret-santa app (separate repo; its build is served from santa-client/).

export interface Elf {
  id: string
  name: string
  santaTo?: string
  /** Random URL key. When set it replaces `id` in the santa URL. Never sent to clients. */
  token?: string
  [key: string]: unknown
}

export interface WishListItem {
  id: string
  /** A product URL or a plain product name; only http(s) values should be rendered as links. */
  link: string
  notes?: string
}

export type WishList = WishListItem[]

/** What the santa client is allowed to see about an elf. */
export interface ElfWithLists {
  name: string
  list: WishList
  santaToObject: { name: string; list: WishList }
}

const ELF_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

/** Valid URL key: either a legacy elf id or a random token. */
export function isValidElfId(id: string): boolean {
  return ELF_ID_PATTERN.test(id)
}

/**
 * Schemes that run code or inline content when used as a link. The `link` field holds either a
 * URL or a plain product name, and the client only makes it clickable when it is http(s); this
 * is a second layer in case a client renders it as an href anyway. Browsers ignore whitespace
 * and control characters inside a scheme (`java\tscript:`), so those are stripped before checking.
 */
function hasScriptScheme(value: string): boolean {
  // eslint-disable-next-line no-control-regex
  return /^(javascript|data|vbscript):/i.test(value.replace(/[\u0000-\u0020\u007f-\u009f]/g, ''))
}

/** The item with only the known fields if it is valid, otherwise null. */
function parseWishListItem(item: unknown): WishListItem | null {
  const { id, link, notes } = (item ?? {}) as Record<string, unknown>
  const { maxTextLength, maxIdLength } = settings.santa
  if (typeof id !== 'string' || id.length === 0 || id.length > maxIdLength) return null
  if (typeof link !== 'string' || link.length > maxTextLength) return null
  const product = link.trim()
  if (product.length === 0 || hasScriptScheme(product)) return null
  if (notes === undefined) return { id, link: product }
  if (typeof notes !== 'string' || notes.length > maxTextLength) return null
  return { id, link: product, notes }
}

/** The list if every item is valid, otherwise null. */
export function parseWishList(body: unknown): WishList | null {
  if (!Array.isArray(body) || body.length > settings.santa.maxItems) return null
  const items = body.map(parseWishListItem)
  return items.every((item) => item !== null) ? items : null
}

export class InvalidElfStateError extends Error {}

export interface SantaStore {
  /** The elf plus who they're buying for, each with their wish list; null if unknown. */
  getElf(key: string): Promise<ElfWithLists | null>
  getList(key: string): Promise<WishList>
  /** Saves a wish list; returns false if the elf does not exist. */
  saveList(key: string, list: WishList): Promise<boolean>
}

export function createSantaStore(dir: string): SantaStore {
  const listPath = (elfId: string) => path.join(dir, `${elfId.toLowerCase()}.json`)
  const readElves = () => readJsonFile<Elf[]>(path.join(dir, 'elves.json'), [])

  /**
   * Elves with a token are only reachable through it (case-sensitive); the rest through their
   * id, ignoring case like their list file name does.
   */
  const findElf = (elves: Elf[], key: string) =>
    elves.find((e) => (e.token ? e.token === key : e.id.toLowerCase() === key.toLowerCase()))

  /** The elf's list file; invalid stored items are dropped so they never reach the client. */
  async function readList(elfId: string): Promise<WishList> {
    if (!isValidElfId(elfId)) return []
    try {
      const stored = await readJsonFile<unknown>(listPath(elfId), [])
      if (!Array.isArray(stored)) return []
      return stored.map(parseWishListItem).filter((item) => item !== null)
    } catch {
      return []
    }
  }

  return {
    async getList(key) {
      if (!isValidElfId(key)) return []
      const elf = findElf(await readElves(), key)
      return elf ? readList(elf.id) : []
    },

    async getElf(key) {
      const elves = await readElves()
      const elf = findElf(elves, key)
      if (!elf) return null

      const santaTo = elves.find((e) => e.id === elf.santaTo)
      if (!santaTo) throw new InvalidElfStateError(`Elf ${elf.id} has no valid santaTo`)

      return {
        name: elf.name,
        list: await readList(elf.id),
        santaToObject: { name: santaTo.name, list: await readList(santaTo.id) }
      }
    },

    async saveList(key, list) {
      if (!isValidElfId(key)) return false
      const elf = findElf(await readElves(), key)
      if (!elf || !isValidElfId(elf.id)) return false
      await fs.writeFile(listPath(elf.id), JSON.stringify(list))
      return true
    }
  }
}

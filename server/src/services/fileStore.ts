import fs from 'node:fs/promises'
import path from 'node:path'
import type { FileEntry } from '@home/shared'
import { isNotFound } from '../lib/jsonFile.ts'
import { resolveInside } from '../lib/safePath.ts'

/**
 * Storage for downloadable files. Kept behind an interface so upload/delete, folders or a
 * remote backend (S3, SFTP) can be added without touching the routes.
 */
export interface FileStore {
  list(): Promise<FileEntry[]>
  /** Absolute path of a stored file, or null if it does not exist. */
  locate(name: string): Promise<string | null>
}

export function createLocalFileStore(dir: string): FileStore {
  return {
    async list() {
      let entries
      try {
        entries = await fs.readdir(dir, { withFileTypes: true })
      } catch (err) {
        if (isNotFound(err)) return []
        throw err
      }

      const files = entries.filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      const listed = await Promise.all(
        files.map(async ({ name }) => {
          const stats = await fs.stat(path.join(dir, name))
          return { name, size: stats.size, modified: stats.mtime.toISOString() }
        })
      )
      return listed.sort((a, b) => a.name.localeCompare(b.name))
    },

    async locate(name) {
      const filePath = resolveInside(dir, name)
      if (!filePath) return null
      try {
        // lstat so a symlink pointing outside the directory is never served (list() skips them too)
        return (await fs.lstat(filePath)).isFile() ? filePath : null
      } catch (err) {
        if (isNotFound(err)) return null
        throw err
      }
    }
  }
}

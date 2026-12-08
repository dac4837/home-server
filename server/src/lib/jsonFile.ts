import fs from 'node:fs/promises'

/** Parsed JSON from `filePath`, or `fallback` if the file does not exist. */
export async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8')) as T
  } catch (err) {
    if (isNotFound(err)) return fallback
    throw err
  }
}

export function isNotFound(err: unknown): boolean {
  return (err as NodeJS.ErrnoException | undefined)?.code === 'ENOENT'
}

import path from 'node:path'

/**
 * True for a plain file name: no directory separators, no traversal, no hidden files.
 * Nested paths are intentionally unsupported until directory support is redesigned.
 */
export function isSafeFileName(name: unknown): name is string {
  return (
    typeof name === 'string' &&
    name.length > 0 &&
    name.length <= 255 &&
    !name.startsWith('.') &&
    !/[/\\\0]/.test(name)
  )
}

/** Absolute path of `name` inside `dir`, or null if the name could escape the directory. */
export function resolveInside(dir: string, name: unknown): string | null {
  if (!isSafeFileName(name)) return null

  const root = path.resolve(dir)
  const resolved = path.resolve(root, name)
  return path.dirname(resolved) === root ? resolved : null
}

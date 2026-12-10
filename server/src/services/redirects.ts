import { readJsonFile } from '../lib/jsonFile.ts'

export interface Redirect {
  path: string
  url: string
}

const SLUG_PATTERN = /^[\w-]+$/

function isValidRedirect(entry: unknown): entry is Redirect {
  const { path, url } = (entry ?? {}) as Record<string, unknown>
  if (typeof path !== 'string' || typeof url !== 'string' || !SLUG_PATTERN.test(path)) {
    return false
  }
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol)
  } catch {
    return false
  }
}

/** Map of slug -> URL. Invalid entries are skipped with a warning. */
export function parseRedirects(entries: unknown): Map<string, string> {
  const redirects = new Map<string, string>()
  if (!Array.isArray(entries)) {
    console.warn('redirects.json should contain an array; ignoring it')
    return redirects
  }
  for (const entry of entries) {
    if (isValidRedirect(entry)) redirects.set(entry.path, entry.url)
    else console.warn('Skipping invalid redirect:', entry)
  }
  return redirects
}

export async function loadRedirects(filePath: string): Promise<Map<string, string>> {
  return parseRedirects(await readJsonFile<unknown>(filePath, []))
}

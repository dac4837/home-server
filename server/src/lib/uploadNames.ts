import path from 'node:path'

const MAX_BASE_LENGTH = 100

/** Keeps letters, numbers, dash, underscore, dot and parentheses; spaces become underscores. */
export function sanitizeBaseName(name: string): string {
  const cleaned = name
    .replace(/\s+/g, '_')
    .replace(/[^\w\-.()]/g, '')
    .replace(/^\.+/, '')
    .slice(0, MAX_BASE_LENGTH)
  return cleaned || 'upload'
}

function sanitizeExtension(ext: string): string {
  return /^\.[A-Za-z0-9]{1,10}$/.test(ext) ? ext.toLowerCase() : ''
}

/** Unique, filesystem-safe name for an uploaded file, e.g. `My_Photo_1700000000000.jpg`. */
export function buildUploadFileName(originalName: string, now = Date.now()): string {
  const ext = path.extname(originalName)
  const base = sanitizeBaseName(path.basename(originalName, ext))
  return `${base}_${now}${sanitizeExtension(ext)}`
}

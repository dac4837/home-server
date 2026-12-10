import path from 'node:path'

const MIME_TYPES_BY_EXTENSION: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.heic': 'image/heic',
  '.avif': 'image/avif'
}

const SUPPORTED_MIME_TYPES = new Set(Object.values(MIME_TYPES_BY_EXTENSION))

/** Image MIME type for an upload, preferring the file extension, or null if unsupported. */
export function getImageMimeType(fileName: string, reportedMimeType?: string): string | null {
  const byExtension = MIME_TYPES_BY_EXTENSION[path.extname(fileName).toLowerCase()]
  if (byExtension) return byExtension
  return reportedMimeType && SUPPORTED_MIME_TYPES.has(reportedMimeType) ? reportedMimeType : null
}

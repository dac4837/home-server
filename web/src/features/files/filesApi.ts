import type { FileEntry } from '@home/shared'
import { authorizedRequest } from '../../api/authorized.ts'

export async function listSecureFiles(): Promise<FileEntry[]> {
  return (await (await authorizedRequest('/api/secure-files')).json()) as FileEntry[]
}

export async function downloadSecureFile(name: string): Promise<Blob> {
  const query = new URLSearchParams({ name })
  return (await authorizedRequest(`/api/secure-files/download?${query}`)).blob()
}

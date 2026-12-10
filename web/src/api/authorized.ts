import { getAccessToken } from '../auth/msal.ts'
import { ApiError, request } from './http.ts'

async function withToken(url: string, init: RequestInit, forceRefresh: boolean) {
  const token = await getAccessToken({ forceRefresh })
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${token}`)
  return request(url, { ...init, headers })
}

/** Authenticated request; retries once with a fresh token if the server says it expired. */
export async function authorizedRequest(url: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await withToken(url, init, false)
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return withToken(url, init, true)
    throw err
  }
}

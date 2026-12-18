import type { ApiErrorBody } from '@home/shared'

/** A failed API call. `message` is safe to show to the user. */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as Partial<ApiErrorBody>
    if (body.error) return body.error
  } catch {
    // not JSON
  }
  return `Request failed (${response.status})`
}

/** fetch() that throws ApiError for non-2xx responses. */
export async function request(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init)
  if (!response.ok) throw new ApiError(response.status, await errorMessage(response))
  return response
}

export async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  return (await (await request(url, init)).json()) as T
}

/** Request options that POST `body` as JSON. */
export const jsonPost = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body)
})

export function postJson(url: string, body: unknown): Promise<Response> {
  return request(url, jsonPost(body))
}

/** Readable error text for anything thrown by an API call. */
export function describeError(err: unknown, fallback = 'Something went wrong'): string {
  return err instanceof ApiError ? err.message : fallback
}

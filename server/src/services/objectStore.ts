import { AwsClient } from 'aws4fetch'

/** A bucket of files in cloud storage. Keys are paths such as `normal/front/<id>.jpg`. */
export interface ObjectStore {
  has(key: string): Promise<boolean>
  put(key: string, body: Uint8Array, contentType: string): Promise<void>
  /** Removes an object; removing one that isn't there is not an error. */
  delete(key: string): Promise<void>
  /** Every key that starts with `prefix`. */
  listKeys(prefix: string): Promise<string[]>
  /** A link anyone can download the object from until it expires. */
  signedUrl(key: string, expiresInSeconds: number): Promise<string>
}

/** A Cloudflare R2 bucket and an API token that can read and write it. */
export interface R2BucketOptions {
  accountId: string
  bucket: string
  accessKeyId: string
  secretAccessKey: string
}

const XML_ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }

/** Text of every `<tag>` element in a (flat, trusted) S3 XML response. */
export function xmlValues(xml: string, tag: string): string[] {
  return [...xml.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, 'g'))].map(([, text]) =>
    text!.replace(/&(lt|gt|quot|apos|amp);/g, (_, name: string) => XML_ENTITIES[name]!)
  )
}

/**
 * An R2 bucket, through R2's S3-compatible API. Each bucket has its own token, so one feature
 * (e.g. card images) can never read another's files.
 */
export function createR2ObjectStore(
  { accountId, bucket, accessKeyId, secretAccessKey }: R2BucketOptions,
  fetchFn: typeof fetch = fetch
): ObjectStore {
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto' })
  const bucketUrl = `https://${accountId}.r2.cloudflarestorage.com/${bucket}`
  const objectUrl = (key: string) =>
    `${bucketUrl}/${key.split('/').map(encodeURIComponent).join('/')}`

  async function send(url: string, init: RequestInit = {}): Promise<Response> {
    return fetchFn(await client.sign(url, init))
  }

  async function failed(response: Response, action: string): Promise<Error> {
    return new Error(`R2 ${action} failed (${response.status}): ${await response.text()}`)
  }

  return {
    async has(key) {
      const response = await send(objectUrl(key), { method: 'HEAD' })
      if (response.status === 404) return false
      if (!response.ok) throw await failed(response, `HEAD ${key}`)
      return true
    },

    async put(key, body, contentType) {
      const response = await send(objectUrl(key), {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body
      })
      if (!response.ok) throw await failed(response, `PUT ${key}`)
    },

    async delete(key) {
      const response = await send(objectUrl(key), { method: 'DELETE' })
      if (!response.ok && response.status !== 404) throw await failed(response, `DELETE ${key}`)
    },

    async listKeys(prefix) {
      const keys: string[] = []
      let token: string | undefined
      do {
        const query = new URLSearchParams({ 'list-type': '2', prefix })
        if (token) query.set('continuation-token', token)
        const response = await send(`${bucketUrl}?${query}`)
        if (!response.ok) throw await failed(response, `list ${prefix}`)
        const xml = await response.text()
        keys.push(...xmlValues(xml, 'Key'))
        token =
          xmlValues(xml, 'IsTruncated')[0] === 'true'
            ? xmlValues(xml, 'NextContinuationToken')[0]
            : undefined
      } while (token)
      return keys
    },

    async signedUrl(key, expiresInSeconds) {
      const url = new URL(objectUrl(key))
      url.searchParams.set('X-Amz-Expires', String(expiresInSeconds))
      const signed = await client.sign(url.toString(), { aws: { signQuery: true } })
      return signed.url
    }
  }
}

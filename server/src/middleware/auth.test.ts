import type { NextFunction, Request, Response } from 'express'
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { createAuthenticator } from './auth.ts'

const CLIENT_ID = 'client-id'
const ISSUER = 'https://login.microsoftonline.com/9188040d-6c67-4c5b-b112-36a304b66dad/v2.0'

let privateKey: CryptoKey
let authenticate: ReturnType<typeof createAuthenticator>

beforeAll(async () => {
  const keys = await generateKeyPair('RS256')
  privateKey = keys.privateKey
  const jwk = { ...(await exportJWK(keys.publicKey)), kid: 'test-key', alg: 'RS256' }
  authenticate = createAuthenticator({
    clientId: CLIENT_ID,
    allowedUsers: ['Me@Example.com'],
    getKey: createLocalJWKSet({ keys: [jwk] })
  })
})

function token(claims: Record<string, unknown>, { audience = CLIENT_ID, expiresIn = '1h' } = {}) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
    .setIssuer(ISSUER)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(privateKey)
}

async function run(authorization?: string) {
  const req = { headers: { authorization } } as Request
  const next = vi.fn() as NextFunction
  const error = await Promise.resolve(authenticate(req, {} as Response, next)).then(
    () => undefined,
    (err: unknown) => err as { status: number }
  )
  return { req, next, error }
}

describe('createAuthenticator', () => {
  it('accepts a valid token for an allowed user', async () => {
    const { req, next, error } = await run(
      `Bearer ${await token({ preferred_username: 'me@example.com', name: 'Me' })}`
    )
    expect(error).toBeUndefined()
    expect(next).toHaveBeenCalledOnce()
    expect(req.user).toEqual({ email: 'me@example.com', name: 'Me' })
  })

  it('returns 401 without a token', async () => {
    expect((await run()).error?.status).toBe(401)
  })

  it('returns 401 for expired tokens and the wrong audience', async () => {
    const expired = await token({ preferred_username: 'me@example.com' }, { expiresIn: '-1m' })
    const wrongAudience = await token({ preferred_username: 'me@example.com' }, { audience: 'x' })
    expect((await run(`Bearer ${expired}`)).error?.status).toBe(401)
    expect((await run(`Bearer ${wrongAudience}`)).error?.status).toBe(401)
  })

  it('returns 403 for users not on the allow list', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { next, error } = await run(`Bearer ${await token({ preferred_username: 'x@y.com' })}`)
    expect(error?.status).toBe(403)
    expect(next).not.toHaveBeenCalled()
  })
})

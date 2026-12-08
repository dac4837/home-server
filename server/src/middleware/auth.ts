import type { RequestHandler } from 'express'
import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose'
import { forbidden, unauthorized } from '../lib/httpError.ts'

// Personal Microsoft accounts ("consumers" tenant)
const JWKS_URI = 'https://login.microsoftonline.com/common/discovery/v2.0/keys'
const ISSUER = 'https://login.microsoftonline.com/9188040d-6c67-4c5b-b112-36a304b66dad/v2.0'

export interface AuthUser {
  email: string
  name?: string
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser
  }
}

export interface AuthOptions {
  clientId: string
  allowedUsers: string[]
  getKey?: JWTVerifyGetKey
}

/**
 * Verifies the bearer access token issued by Microsoft and checks the user is allow-listed.
 * 401 means "get a new token"; 403 means "token is fine but you're not allowed in".
 */
export function createAuthenticator({
  clientId,
  allowedUsers,
  getKey = createRemoteJWKSet(new URL(JWKS_URI))
}: AuthOptions): RequestHandler {
  const allowed = new Set(allowedUsers.map((user) => user.toLowerCase()))

  async function verify(token: string): Promise<JWTPayload> {
    try {
      const { payload } = await jwtVerify(token, getKey, { audience: clientId, issuer: ISSUER })
      return payload
    } catch {
      throw unauthorized('Invalid or expired access token')
    }
  }

  return async (req, _res, next) => {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]
    if (!token) throw unauthorized('Missing access token')

    const payload = await verify(token)

    const email = typeof payload.preferred_username === 'string' ? payload.preferred_username : ''
    if (!allowed.has(email.toLowerCase())) {
      console.warn('Unauthorized access attempt:', { email, name: payload.name })
      throw forbidden('User not authorized')
    }

    req.user = { email, name: typeof payload.name === 'string' ? payload.name : undefined }
    next()
  }
}

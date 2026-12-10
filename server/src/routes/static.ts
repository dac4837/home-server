import path from 'node:path'
import express, { Router } from 'express'
import { notFound } from '../lib/httpError.ts'

/**
 * Serves the React app plus the secret-santa build. Unknown GET paths fall back to the React
 * app's index.html so client-side routes work on refresh.
 */
export function staticRouter(webDist: string, santaClient: string): Router {
  const router = Router()

  // Microsoft's login redirect lands here. It needs the standalone MSAL bridge page, served
  // without the Cross-Origin-Opener-Policy header Helmet adds and never cached.
  router.get('/auth_callback', (_req, res) => {
    res.removeHeader('Cross-Origin-Opener-Policy')
    res.setHeader('Cache-Control', 'no-store')
    res.sendFile(path.join(webDist, 'auth-bridge.html'))
  })

  router.use(express.static(webDist))
  // the santa build references its assets from the site root
  router.use(express.static(santaClient, { index: false }))
  router.use('/santa', (_req, res) => res.sendFile(path.join(santaClient, 'index.html')))

  router.use('/api', () => {
    throw notFound('Not found')
  })
  router.get('/{*path}', (_req, res) => res.sendFile(path.join(webDist, 'index.html')))

  return router
}

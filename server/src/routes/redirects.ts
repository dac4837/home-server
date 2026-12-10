import { Router } from 'express'

/** Personal short links, e.g. `/google` -> https://google.com (configured in redirects.json). */
export function redirectsRouter(redirects: ReadonlyMap<string, string>): Router {
  const router = Router()
  router.get('/:slug', (req, res, next) => {
    const url = redirects.get(req.params.slug)
    if (url) res.redirect(url)
    else next()
  })
  return router
}

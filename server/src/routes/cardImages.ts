import { Router, type RequestHandler } from 'express'
import { isScryfallId, type CardSide } from '@home/shared'
import { settings } from '../config.ts'
import { HttpError, notFound } from '../lib/httpError.ts'
import type { CardImageStore } from '../services/cardImages.ts'

/**
 * Card images for Tabletop Simulator decks: `/magic/<Scryfall id>` and `/magic/<id>/back`
 * redirect to a short-lived link to the image in our bucket. Exported deck files hold these
 * URLs, so keep them working. Anything after `?` (the card name) is ignored.
 */
export function cardImagesRouter(images: CardImageStore | null, limiter: RequestHandler): Router {
  const router = Router()

  const redirect =
    (side: CardSide): RequestHandler =>
    async (req, res) => {
      const id = String(req.params.id)
      if (!isScryfallId(id)) throw notFound('Card image not found')
      if (!images) throw new HttpError(503, 'Card images are not configured')

      const link = await images.linkFor(id, side)
      if (!link) throw notFound('Card image not found')
      // well inside the link's lifetime
      res.set('Cache-Control', `private, max-age=${settings.cardImages.browserCacheSeconds}`)
      res.redirect(302, link)
    }

  router.get('/:id', limiter, redirect('front'))
  router.get('/:id/back', limiter, redirect('back'))
  return router
}

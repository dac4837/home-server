import { Router, type RequestHandler } from 'express'
import multer from 'multer'
import type { PhotoDeckResponse } from '@home/shared'
import { settings } from '../config.ts'
import { HttpError, badRequest } from '../lib/httpError.ts'
import { getImageMimeType } from '../lib/images.ts'
import type { CardCatalog } from '../services/cardCatalog.ts'
import type { CardRecognizer, ImageInput } from '../services/cardRecognizer.ts'
import { buildDeck, countCardNames } from '../services/deckBuilder.ts'

const { maxCount, maxFileBytes } = settings.magicPhotos

function toImageInputs(files: Express.Multer.File[]): ImageInput[] {
  return files.map((file) => {
    const mimeType = getImageMimeType(file.originalname, file.mimetype)
    if (!mimeType) throw badRequest(`${file.originalname} is not a supported image`)
    return { data: file.buffer, mimeType }
  })
}

/** Magic: The Gathering deck tools (`/api/magic`). */
export function magicRouter(
  catalog: CardCatalog,
  recognizer: CardRecognizer | null,
  limiter: RequestHandler
): Router {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxFileBytes, files: maxCount }
  })

  const router = Router()

  router.post('/deck-from-photos', limiter, upload.array('photos', maxCount), async (req, res) => {
    if (!recognizer) throw new HttpError(503, 'Photo recognition is not configured')

    const files = (req.files ?? []) as Express.Multer.File[]
    if (!files.length) throw badRequest('No photos uploaded')

    const { titles, warning } = await recognizer.recognize(toImageInputs(files))
    const { deck, notFound } = await buildDeck(countCardNames(titles), catalog)

    const messages = [warning]
    if (notFound.length) messages.push(`Could not find: ${notFound.join(', ')}.`)

    const body: PhotoDeckResponse = {
      cards: titles,
      message: messages.filter(Boolean).join(' '),
      deck
    }
    res.json(body)
  })

  return router
}

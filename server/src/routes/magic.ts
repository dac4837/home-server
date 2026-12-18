import { Router, type RequestHandler } from 'express'
import multer from 'multer'
import type { DeckListRequest, DeckResponse, PhotoDeckResponse } from '@home/shared'
import { settings } from '../config.ts'
import { HttpError, badRequest } from '../lib/httpError.ts'
import { getImageMimeType } from '../lib/images.ts'
import type { CardCatalog } from '../services/cardCatalog.ts'
import type { CardRecognizer, ImageInput } from '../services/cardRecognizer.ts'
import { buildDeck, countCardNames, notFoundMessage } from '../services/deckBuilder.ts'
import { parseDeckList } from '../services/deckListParser.ts'

const { maxCount, maxFileBytes } = settings.magicPhotos
const { maxCards, maxCopies } = settings.deckList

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
  limiters: { photos: RequestHandler; lists: RequestHandler }
): Router {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxFileBytes, files: maxCount }
  })

  const router = Router()

  router.post(
    '/deck-from-photos',
    limiters.photos,
    upload.array('photos', maxCount),
    async (req, res) => {
      if (!recognizer) throw new HttpError(503, 'Photo recognition is not configured')

      const files = (req.files ?? []) as Express.Multer.File[]
      if (!files.length) throw badRequest('No photos uploaded')

      const { titles, warning } = await recognizer.recognize(toImageInputs(files))
      const { deck, notFound } = await buildDeck(
        { commanders: [], mainBoard: countCardNames(titles), sideBoard: [] },
        catalog
      )

      const body: PhotoDeckResponse = {
        cards: titles,
        message: [warning, notFoundMessage(notFound)].filter(Boolean).join(' '),
        deck
      }
      res.json(body)
    }
  )

  router.post('/deck-from-list', limiters.lists, async (req, res) => {
    const { list } = (req.body ?? {}) as Partial<DeckListRequest>
    if (typeof list !== 'string' || !list.trim()) throw badRequest('Paste a deck list')

    const request = parseDeckList(list)
    const cards = [...request.commanders, ...request.mainBoard, ...request.sideBoard]
    if (!cards.length) {
      throw badRequest(
        'No cards found. Each card line should start with a quantity, e.g. "4 Shock".'
      )
    }
    if (new Set(cards.map((card) => card.name.toLowerCase())).size > maxCards) {
      throw badRequest(`Deck lists can have at most ${maxCards} different cards`)
    }
    if (cards.reduce((total, card) => total + card.quantity, 0) > maxCopies) {
      throw badRequest(`Deck lists can have at most ${maxCopies} cards in total`)
    }

    const { deck, notFound } = await buildDeck(request, catalog)
    const body: DeckResponse = { name: request.name, message: notFoundMessage(notFound), deck }
    res.json(body)
  })

  return router
}

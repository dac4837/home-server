import express, { type RequestHandler } from 'express'
import helmet from 'helmet'
import { CARD_IMAGE_PATH } from '@home/shared'
import { settings } from './config.ts'
import { errorHandler } from './middleware/errorHandler.ts'
import { hourlyRateLimit } from './middleware/rateLimit.ts'
import { cardImagesRouter } from './routes/cardImages.ts'
import { publicFilesRouter, secureFilesRouter } from './routes/files.ts'
import { magicRouter } from './routes/magic.ts'
import { messagesRouter } from './routes/messages.ts'
import { redirectsRouter } from './routes/redirects.ts'
import { santaRouter } from './routes/santa.ts'
import { staticRouter } from './routes/static.ts'
import { uploadsRouter } from './routes/uploads.ts'
import type { CardCatalog } from './services/cardCatalog.ts'
import type { CardImageStore } from './services/cardImages.ts'
import type { CardRecognizer } from './services/cardRecognizer.ts'
import type { FileStore } from './services/fileStore.ts'
import type { MessageStore } from './services/messageStore.ts'
import type { SantaStore } from './services/santaStore.ts'

export interface AppDependencies {
  trustProxy: string | false
  webDist: string
  santaClient: string
  uploadDir: string
  authenticate: RequestHandler
  secureFiles: FileStore
  publicFiles: FileStore
  messages: MessageStore
  catalog: CardCatalog
  recognizer: CardRecognizer | null
  cardImages: CardImageStore | null
  santa: SantaStore
  redirects: ReadonlyMap<string, string>
}

export function createApp(deps: AppDependencies): express.Express {
  const limits = settings.rateLimitsPerHour
  const app = express()
  app.set('trust proxy', deps.trustProxy)

  app.use((_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow')
    next()
  })

  // CSP is off because the secret-santa build relies on an inline runtime script.
  app.use(helmet({ contentSecurityPolicy: false }))
  app.use(express.json())

  app.get('/health', (_req, res) => {
    res.send('UP')
  })

  app.use('/api/secure-files', secureFilesRouter(deps.secureFiles, deps.authenticate))
  app.use('/api/uploads', uploadsRouter(deps.uploadDir, hourlyRateLimit(limits.uploads)))
  app.use('/api/messages', messagesRouter(deps.messages, hourlyRateLimit(limits.messages)))
  app.use(
    '/api/magic',
    magicRouter(deps.catalog, deps.recognizer, {
      photos: hourlyRateLimit(limits.aiPhotos),
      lists: hourlyRateLimit(limits.deckLists)
    })
  )
  app.use(CARD_IMAGE_PATH, cardImagesRouter(deps.cardImages, hourlyRateLimit(limits.cardImages)))
  app.use('/files', publicFilesRouter(deps.publicFiles))
  app.use(santaRouter(deps.santa))
  app.use(redirectsRouter(deps.redirects))
  app.use(staticRouter(deps.webDist, deps.santaClient))

  app.use(errorHandler)
  return app
}

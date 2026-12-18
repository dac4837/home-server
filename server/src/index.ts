import { createApp } from './app.ts'
import { loadConfig } from './config.ts'
import { createAuthenticator } from './middleware/auth.ts'
import { createCardCatalog } from './services/cardCatalog.ts'
import { createCardImageStore } from './services/cardImages.ts'
import { createGeminiCardRecognizer } from './services/cardRecognizer.ts'
import { createLocalFileStore } from './services/fileStore.ts'
import { createMessageStore } from './services/messageStore.ts'
import { createR2ObjectStore } from './services/objectStore.ts'
import { loadRedirects } from './services/redirects.ts'
import { createSantaStore } from './services/santaStore.ts'

const config = loadConfig()
const { paths } = config

if (!config.ai) console.warn('GEMINI_API_KEY not set; photo deck building is disabled')
if (!config.magicBucket) {
  console.warn('R2_MAGIC_BUCKET not set; card images for deck files are disabled')
}

const app = createApp({
  trustProxy: config.trustProxy,
  webDist: config.webDist,
  santaClient: paths.santaClient,
  uploadDir: paths.uploads,
  authenticate: createAuthenticator(config.auth),
  secureFiles: createLocalFileStore(paths.secureFiles),
  publicFiles: createLocalFileStore(paths.publicFiles),
  messages: createMessageStore(paths.messages, config.recipients),
  catalog: createCardCatalog({ indexFile: paths.cardIndex }),
  recognizer: config.ai && createGeminiCardRecognizer(config.ai),
  cardImages:
    config.magicBucket && createCardImageStore({ bucket: createR2ObjectStore(config.magicBucket) }),
  santa: createSantaStore(paths.elves),
  redirects: await loadRedirects(paths.redirects)
})

app.listen(config.port, () => {
  console.log(`Server listening on port ${config.port}`)
})

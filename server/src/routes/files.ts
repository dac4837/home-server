import { Router, type RequestHandler } from 'express'
import { badRequest, notFound } from '../lib/httpError.ts'
import { isSafeFileName } from '../lib/safePath.ts'
import type { FileStore } from '../services/fileStore.ts'

function downloadHandler(
  store: FileStore,
  getName: (req: Parameters<RequestHandler>[0]) => unknown
): RequestHandler {
  return async (req, res) => {
    const name = getName(req)
    if (!isSafeFileName(name)) throw badRequest('Bad file name')

    const filePath = await store.locate(name)
    if (!filePath) throw notFound('File not found')

    res.download(filePath, name)
  }
}

/** Files that only allow-listed users can see (`/api/secure-files`). */
export function secureFilesRouter(store: FileStore, authenticate: RequestHandler): Router {
  const router = Router()
  router.use(authenticate)
  router.get('/', async (_req, res) => {
    res.json(await store.list())
  })
  router.get(
    '/download',
    downloadHandler(store, (req) => req.query.name)
  )
  return router
}

/** Public download links (`/files/:fileName`). */
export function publicFilesRouter(store: FileStore): Router {
  const router = Router()
  router.get(
    '/:fileName',
    downloadHandler(store, (req) => req.params.fileName)
  )
  return router
}

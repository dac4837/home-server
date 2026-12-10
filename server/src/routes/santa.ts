import { Router } from 'express'
import { badRequest, notFound } from '../lib/httpError.ts'
import { InvalidElfStateError, isValidElfId, type SantaStore } from '../services/santaStore.ts'

/** API used by the secret-santa client (paths are fixed by that app). */
export function santaRouter(store: SantaStore): Router {
  const router = Router()

  router.param('elfId', (_req, _res, next, elfId: string) => {
    next(isValidElfId(elfId) ? undefined : badRequest('Invalid elf id'))
  })

  router.get('/elf/:elfId', async (req, res) => {
    try {
      const elf = await store.getElf(req.params.elfId)
      if (!elf) throw notFound('elf not found')
      res.json(elf)
    } catch (err) {
      if (err instanceof InvalidElfStateError) {
        res.status(500).send('Invalid elf state')
        return
      }
      throw err
    }
  })

  router.get('/elfList/:elfId', async (req, res) => {
    res.json(await store.getList(req.params.elfId))
  })

  router.put('/elfList/:elfId', async (req, res) => {
    if (!Array.isArray(req.body)) throw badRequest('List must be an array')
    const saved = await store.saveList(req.params.elfId, req.body)
    if (!saved) throw notFound('elf not found')
    res.end()
  })

  return router
}

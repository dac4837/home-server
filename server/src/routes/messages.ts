import { Router, type RequestHandler } from 'express'
import { badRequest, notFound } from '../lib/httpError.ts'
import { validateMessage, type MessageStore } from '../services/messageStore.ts'

/** "Hi <name>" message drop (`/api/messages/:recipient`). */
export function messagesRouter(store: MessageStore, limiter: RequestHandler): Router {
  const router = Router()
  router.post('/:recipient', limiter, async (req, res) => {
    const recipient = String(req.params.recipient)
    if (!store.recipients.includes(recipient)) throw notFound('Unknown recipient')

    const { message, errors } = validateMessage(req.body)
    if (!message) throw badRequest(errors.join(' '))

    await store.save(recipient, message)
    res.status(201).end()
  })
  return router
}

import type { ErrorRequestHandler } from 'express'
import multer from 'multer'
import { HttpError } from '../lib/httpError.ts'

const MULTER_STATUS: Partial<Record<multer.ErrorCode, number>> = {
  LIMIT_FILE_SIZE: 413,
  LIMIT_FILE_COUNT: 400,
  LIMIT_UNEXPECTED_FILE: 400
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message })
    return
  }

  if (err instanceof multer.MulterError) {
    res.status(MULTER_STATUS[err.code] ?? 400).json({ error: err.message })
    return
  }

  // body-parser errors (malformed JSON, payload too large) carry a client-safe status
  const status = (err as { status?: number }).status
  if (status && status >= 400 && status < 500) {
    res.status(status).json({ error: 'Invalid request' })
    return
  }

  console.error(err)
  res.status(500).json({ error: 'Something went wrong' })
}

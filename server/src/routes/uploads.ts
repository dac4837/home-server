import fs from 'node:fs'
import { Router, type RequestHandler } from 'express'
import multer from 'multer'
import type { UploadResponse } from '@home/shared'
import { settings } from '../config.ts'
import { badRequest } from '../lib/httpError.ts'
import { buildUploadFileName } from '../lib/uploadNames.ts'

/** Public file drop (`/api/uploads`). */
export function uploadsRouter(uploadDir: string, limiter: RequestHandler): Router {
  fs.mkdirSync(uploadDir, { recursive: true })

  const upload = multer({
    storage: multer.diskStorage({
      destination: uploadDir,
      filename: (_req, file, done) => done(null, buildUploadFileName(file.originalname))
    }),
    limits: { fileSize: settings.uploads.maxFileBytes, files: 1 }
  })

  const router = Router()
  router.post('/', limiter, upload.single('file'), (req, res) => {
    if (!req.file) throw badRequest('No file uploaded')
    const body: UploadResponse = { filename: req.file.filename }
    res.status(201).json(body)
  })
  return router
}

import { rateLimit } from 'express-rate-limit'

const HOUR_MS = 60 * 60 * 1000

/** Limits each client IP to `limit` requests per hour. */
export const hourlyRateLimit = (limit: number) =>
  rateLimit({
    windowMs: HOUR_MS,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many requests, try again later' }
  })

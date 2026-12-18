import path from 'node:path'
import { MAX_DECK_PHOTOS } from '@home/shared'
import { listEnv, numberEnv, requiredEnv, type Env } from './lib/env.ts'
import type { GeminiOptions } from './services/cardRecognizer.ts'
import type { R2BucketOptions } from './services/objectStore.ts'

const MB = 1024 * 1024
const HOUR_SECONDS = 60 * 60

/**
 * App settings that are the same on every machine. Change them here; modules import what they
 * need. Per-machine settings and secrets come from `.env` instead (see `loadConfig` below).
 */
export const settings = {
  uploads: { maxFileBytes: 100 * MB },
  magicPhotos: { maxCount: MAX_DECK_PHOTOS, maxFileBytes: 20 * MB },
  /**
   * Each distinct card name may cost a Scryfall request; every copy becomes its own card in the
   * editor.
   */
  deckList: { maxCards: 250, maxCopies: 1000 },
  messages: {
    nameLength: { min: 2, max: 100 },
    messageLength: { min: 5, max: 10_000 }
  },
  santa: { maxItems: 100, maxIdLength: 64, maxTextLength: 2000 },
  cardImages: { linkTtlSeconds: 24 * HOUR_SECONDS, browserCacheSeconds: HOUR_SECONDS },
  /**
   * Per-IP limits for the public endpoints that write to disk or cost money. Card images are
   * generous: Tabletop Simulator asks for every card in a deck at once, for every player.
   */
  rateLimitsPerHour: { messages: 20, uploads: 30, aiPhotos: 30, deckLists: 60, cardImages: 3000 },
  /** Used when the matching AI_* variable is not set. */
  aiDefaults: { temperature: 1, topP: 0.95, maxOutputTokens: 5000 }
} as const

/** Per-machine settings from `.env` (documented in `.env.example`). */
export interface Config {
  port: number
  trustProxy: string | false
  webDist: string
  paths: DataPaths
  auth: { clientId: string; allowedUsers: string[] }
  /** Each recipient gets a `/hi<name>` page and a `<name>-messages/` folder. */
  recipients: string[]
  /** null when GEMINI_API_KEY is not set (photo deck building disabled). */
  ai: GeminiOptions | null
  /** null when R2_MAGIC_BUCKET is not set (card images for deck files disabled). */
  magicBucket: R2BucketOptions | null
}

export interface DataPaths {
  secureFiles: string
  publicFiles: string
  uploads: string
  messages: string
  elves: string
  santaClient: string
  cardIndex: string
  redirects: string
}

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..')

export function loadConfig(env: Env = process.env): Config {
  const port = Number(requiredEnv(env, 'PORT'))
  if (!Number.isInteger(port) || port <= 0) throw new Error('PORT must be a positive integer')

  return {
    port,
    trustProxy: env.TRUST_PROXY ?? false,
    webDist: path.join(REPO_ROOT, 'web', 'dist'),
    paths: resolveDataPaths(env),
    auth: {
      clientId: requiredEnv(env, 'CLIENT_ID'),
      allowedUsers: listEnv(env, 'ALLOWED_USERS')
    },
    recipients: listEnv(env, 'MESSAGE_RECIPIENTS'),
    ai: loadAiConfig(env),
    magicBucket: loadMagicBucketConfig(env)
  }
}

/**
 * Runtime data lives under DATA_DIR (default `<repo>/data`). The folder names match the old
 * home-server layout so DATA_DIR can point at the old checkout during migration.
 */
export function resolveDataPaths(env: Env = process.env): DataPaths {
  const dataDir = path.resolve(REPO_ROOT, env.DATA_DIR ?? 'data')
  const inData = (name: string) => path.join(dataDir, name)
  return {
    secureFiles: inData('securefiles'),
    publicFiles: inData('files'),
    uploads: inData('uploads'),
    messages: dataDir,
    elves: inData('elves'),
    santaClient: inData('santa-client'),
    cardIndex: inData('card-index.json'),
    redirects: inData('redirects.json')
  }
}

/**
 * The Cloudflare R2 bucket for card images, or null when R2_MAGIC_BUCKET is not set. Scripts
 * use it too, so it doesn't need the rest of the web-server environment.
 */
export function loadMagicBucketConfig(env: Env = process.env): R2BucketOptions | null {
  const bucket = env.R2_MAGIC_BUCKET?.trim()
  if (!bucket) return null
  return {
    accountId: requiredEnv(env, 'R2_ACCOUNT_ID'),
    bucket,
    accessKeyId: requiredEnv(env, 'R2_MAGIC_ACCESS_KEY_ID'),
    secretAccessKey: requiredEnv(env, 'R2_MAGIC_SECRET_ACCESS_KEY')
  }
}

function loadAiConfig(env: Env): GeminiOptions | null {
  const apiKey = env.GEMINI_API_KEY?.trim()
  if (!apiKey) return null

  const defaults = settings.aiDefaults
  return {
    apiKey,
    model: requiredEnv(env, 'AI_MODEL_NAME'),
    prompt: requiredEnv(env, 'AI_PROMPT'),
    systemPrompt: env.AI_SYSTEM_PROMPT,
    temperature: numberEnv(env, 'AI_TEMPERATURE', defaults.temperature),
    topP: numberEnv(env, 'AI_TOP_P', defaults.topP),
    maxOutputTokens: numberEnv(env, 'AI_MAX_OUTPUT_TOKENS', defaults.maxOutputTokens)
  }
}

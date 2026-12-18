import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadConfig, loadMagicBucketConfig, settings } from './config.ts'

const baseEnv = {
  PORT: '8080',
  CLIENT_ID: 'client',
  ALLOWED_USERS: ' a@x.com, ,B@y.com ',
  MESSAGE_RECIPIENTS: ' james, ,anna '
}
const r2Env = {
  R2_ACCOUNT_ID: 'acct',
  R2_MAGIC_BUCKET: 'home-magic',
  R2_MAGIC_ACCESS_KEY_ID: 'id',
  R2_MAGIC_SECRET_ACCESS_KEY: 'secret'
}
const aiEnv = {
  ...baseEnv,
  GEMINI_API_KEY: 'key',
  AI_MODEL_NAME: 'model-x',
  AI_PROMPT: 'list cards'
}

describe('loadConfig', () => {
  it('parses required settings', () => {
    const config = loadConfig(baseEnv)
    expect(config.port).toBe(8080)
    expect(config.auth).toEqual({ clientId: 'client', allowedUsers: ['a@x.com', 'B@y.com'] })
    expect(config.recipients).toEqual(['james', 'anna'])
    expect(config.trustProxy).toBe(false)
  })

  it.each(['PORT', 'CLIENT_ID', 'ALLOWED_USERS', 'MESSAGE_RECIPIENTS'])(
    'fails fast without %s',
    (name) => {
      expect(() => loadConfig({ ...baseEnv, [name]: '' })).toThrow(name)
    }
  )

  it('rejects a non-numeric port', () => {
    expect(() => loadConfig({ ...baseEnv, PORT: 'abc' })).toThrow('PORT')
  })

  it('resolves data folders under DATA_DIR', () => {
    const { paths } = loadConfig({ ...baseEnv, DATA_DIR: '/srv/home' })
    expect(paths.secureFiles).toBe(path.join('/srv/home', 'securefiles'))
    expect(paths.redirects).toBe(path.join('/srv/home', 'redirects.json'))
  })

  it('disables AI without an API key', () => {
    expect(loadConfig(baseEnv).ai).toBeNull()
  })

  it('reads AI settings and applies numeric defaults and overrides', () => {
    const { ai } = loadConfig({ ...aiEnv, AI_TEMPERATURE: '0.1', AI_TOP_P: 'junk' })
    expect(ai).toMatchObject({
      apiKey: 'key',
      model: 'model-x',
      prompt: 'list cards',
      temperature: 0.1,
      topP: settings.aiDefaults.topP
    })
  })

  it.each(['AI_MODEL_NAME', 'AI_PROMPT'])('fails fast without %s when AI is enabled', (name) => {
    expect(() => loadConfig({ ...aiEnv, [name]: '' })).toThrow(name)
  })

  it('disables card images without an R2 bucket', () => {
    expect(loadConfig(baseEnv).magicBucket).toBeNull()
  })

  it('reads the R2 bucket for card images', () => {
    expect(loadConfig({ ...baseEnv, ...r2Env }).magicBucket).toEqual({
      accountId: 'acct',
      bucket: 'home-magic',
      accessKeyId: 'id',
      secretAccessKey: 'secret'
    })
  })

  it.each(['R2_ACCOUNT_ID', 'R2_MAGIC_ACCESS_KEY_ID', 'R2_MAGIC_SECRET_ACCESS_KEY'])(
    'fails fast without %s when the bucket is set',
    (name) => {
      expect(() => loadMagicBucketConfig({ ...r2Env, [name]: '' })).toThrow(name)
    }
  )
})

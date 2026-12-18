import fs from 'node:fs/promises'
import path from 'node:path'
import type { Express, RequestHandler } from 'express'
import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp, type AppDependencies } from './app.ts'
import { forbidden } from './lib/httpError.ts'
import type { CardRecognizer } from './services/cardRecognizer.ts'
import { createLocalFileStore } from './services/fileStore.ts'
import { makeTempDir } from './test-utils.ts'

// Route-level tests with in-memory fakes; services have their own unit tests.

const allowAll: RequestHandler = (_req, _res, next) => next()
const denyAll: RequestHandler = () => {
  throw forbidden('User not authorized')
}

async function setup(overrides: Partial<AppDependencies> = {}) {
  const dir = await makeTempDir()
  await fs.mkdir(path.join(dir, 'web'))
  await fs.writeFile(path.join(dir, 'web', 'index.html'), '<html>app</html>')
  await fs.mkdir(path.join(dir, 'secure'))
  await fs.writeFile(path.join(dir, 'secure', 'secret.txt'), 'top secret')

  const deps: AppDependencies = {
    trustProxy: false,
    webDist: path.join(dir, 'web'),
    santaClient: path.join(dir, 'santa'),
    uploadDir: path.join(dir, 'uploads'),
    authenticate: allowAll,
    secureFiles: createLocalFileStore(path.join(dir, 'secure')),
    publicFiles: createLocalFileStore(path.join(dir, 'public')),
    messages: { recipients: ['james'], save: vi.fn() },
    catalog: {
      lookupAll: async (names) =>
        new Map(names.map((name) => [name, { name, front: `${name}.jpg` }]))
    },
    recognizer: null,
    cardImages: null,
    santa: { getElf: vi.fn(), getList: vi.fn(), saveList: vi.fn() },
    redirects: new Map([['google', 'https://google.com']]),
    ...overrides
  }
  return { app: createApp(deps), deps, dir }
}

describe('secure files', () => {
  it('lists and downloads files for authenticated users', async () => {
    const { app } = await setup()
    const list = await request(app).get('/api/secure-files')
    expect(list.body).toMatchObject([{ name: 'secret.txt', size: 10 }])

    const download = await request(app).get('/api/secure-files/download?name=secret.txt')
    expect(download.status).toBe(200)
    expect(download.headers['content-disposition']).toContain('secret.txt')
  })

  it('rejects unauthenticated users and bad names', async () => {
    const denied = await setup({ authenticate: denyAll })
    expect((await request(denied.app).get('/api/secure-files')).status).toBe(403)

    const { app } = await setup()
    const traversal = await request(app).get('/api/secure-files/download?name=../web/index.html')
    expect(traversal.status).toBe(400)
  })
})

describe('messages', () => {
  it('saves valid messages and rejects invalid ones', async () => {
    const { app, deps } = await setup()

    await request(app)
      .post('/api/messages/james')
      .send({ name: 'Grandma', message: 'Love you lots' })
      .expect(201)
    expect(deps.messages.save).toHaveBeenCalledWith('james', {
      name: 'Grandma',
      message: 'Love you lots'
    })

    const invalid = await request(app).post('/api/messages/james').send({ name: 'G' })
    expect(invalid.status).toBe(400)
    expect(invalid.body.error).toContain('valid name')

    expect((await request(app).post('/api/messages/nobody').send({})).status).toBe(404)
  })
})

describe('magic photos', () => {
  it('returns 503 when AI is not configured', async () => {
    const { app } = await setup()
    const res = await request(app)
      .post('/api/magic/deck-from-photos')
      .attach('photos', Buffer.from('x'), 'cards.jpg')
    expect(res.status).toBe(503)
  })

  it('builds a deck from recognized titles', async () => {
    const recognizer: CardRecognizer = {
      recognize: async () => ({ titles: ['Island', 'Island'], warning: '' })
    }
    const { app } = await setup({ recognizer })

    const res = await request(app)
      .post('/api/magic/deck-from-photos')
      .attach('photos', Buffer.from('x'), 'cards.jpg')

    expect(res.status).toBe(200)
    expect(res.body.deck.mainBoard).toEqual([{ name: 'Island', front: 'Island.jpg', quantity: 2 }])
  })

  it('rejects non-image uploads', async () => {
    const recognizer: CardRecognizer = { recognize: vi.fn() }
    const { app } = await setup({ recognizer })
    const res = await request(app)
      .post('/api/magic/deck-from-photos')
      .attach('photos', Buffer.from('x'), 'notes.txt')
    expect(res.status).toBe(400)
    expect(recognizer.recognize).not.toHaveBeenCalled()
  })
})

describe('magic deck lists', () => {
  const post = (app: Express, body: object) =>
    request(app).post('/api/magic/deck-from-list').send(body)

  it('builds a deck with a sideboard and reports unknown cards', async () => {
    const { app } = await setup({
      catalog: {
        lookupAll: async (names) =>
          new Map(
            names
              .filter((name) => name !== 'Notacard')
              .map((name) => [name, { name, front: `${name}.jpg` }])
          )
      }
    })

    const res = await post(app, {
      list: 'Name My Burn Deck\nCommander\n1 Atraxa\n\nDeck\n4x Shock (M21) 159\n1 Notacard\n\nSideboard\n2 Negate'
    })

    expect(res.status).toBe(200)
    expect(res.body.deck.commanders).toEqual([{ name: 'Atraxa', front: 'Atraxa.jpg', quantity: 1 }])
    expect(res.body.deck.mainBoard).toEqual([{ name: 'Shock', front: 'Shock.jpg', quantity: 4 }])
    expect(res.body.deck.sideBoard).toEqual([{ name: 'Negate', front: 'Negate.jpg', quantity: 2 }])
    expect(res.body.message).toBe('Could not find: Notacard.')
    expect(res.body.name).toBe('My Burn Deck')
  })

  it('rejects missing, empty and oversized lists', async () => {
    const { app } = await setup()

    expect((await post(app, {})).status).toBe(400)
    expect((await post(app, { list: '   ' })).status).toBe(400)

    const noCards = await post(app, { list: 'Deck\nSideboard' })
    expect(noCards.status).toBe(400)
    expect(noCards.body.error).toContain('start with a quantity')

    const tooMany = Array.from({ length: 251 }, (_, i) => `1 Card ${i}`).join('\n')
    const oversized = await post(app, { list: tooMany })
    expect(oversized.status).toBe(400)
    expect(oversized.body.error).toContain('at most 250')

    const huge = await post(app, { list: '4294967296 Shock' })
    expect(huge.status).toBe(400)
    expect(huge.body.error).toContain('at most 1000 cards in total')
    expect((await post(app, { list: '600 Shock\n\nSideboard\n401 Shock' })).status).toBe(400)
  })

  it('counts a name in several boards once toward the limit', async () => {
    const { app } = await setup()
    const main = Array.from({ length: 200 }, (_, i) => `1 Card ${i}`)
    const side = Array.from({ length: 51 }, (_, i) => `1 Card ${i}`)
    const list = [...main, '', 'Sideboard', ...side].join('\n')

    expect((await post(app, { list })).status).toBe(200)
  })
})

describe('magic card images', () => {
  const SHOCK = 'f9b2ff2a-6dfe-4635-8da2-22d525e82b94'

  it('redirects to a short-lived link, ignoring the name', async () => {
    const linkFor = vi.fn(async (id: string, side: string) => `https://r2.example/${side}/${id}`)
    const { app } = await setup({ cardImages: { linkFor } })

    const front = await request(app).get(`/magic/${SHOCK}?name=shock`)
    expect(front.status).toBe(302)
    expect(front.headers.location).toBe(`https://r2.example/front/${SHOCK}`)
    expect(front.headers['cache-control']).toBe('private, max-age=3600')

    const back = await request(app).get(`/magic/${SHOCK}/back`)
    expect(back.headers.location).toBe(`https://r2.example/back/${SHOCK}`)
  })

  it('returns 404 for unknown cards and ids that are not Scryfall ids', async () => {
    const linkFor = vi.fn(async () => null)
    const { app } = await setup({ cardImages: { linkFor } })

    expect((await request(app).get(`/magic/${SHOCK}/back`)).status).toBe(404)
    expect((await request(app).get('/magic/..%2Fsecret')).status).toBe(404)
    expect(linkFor).toHaveBeenCalledOnce()
  })

  it('returns 503 when R2 is not configured, but still serves the /magic page', async () => {
    const { app } = await setup()
    expect((await request(app).get(`/magic/${SHOCK}`)).status).toBe(503)
    expect((await request(app).get('/magic')).text).toBe('<html>app</html>')
  })
})

describe('uploads', () => {
  it('stores the file under a sanitized name', async () => {
    const { app, dir } = await setup()
    const res = await request(app)
      .post('/api/uploads')
      .attach('file', Buffer.from('hello'), '../my file.txt')
    expect(res.status).toBe(201)
    expect(res.body.filename).toMatch(/^my_file_\d+\.txt$/)
    expect(await fs.readFile(path.join(dir, 'uploads', res.body.filename), 'utf8')).toBe('hello')
  })
})

describe('santa', () => {
  it('rejects wish lists with unsafe links and saves valid ones', async () => {
    const saveList = vi.fn().mockResolvedValue(true)
    const { app } = await setup({ santa: { getElf: vi.fn(), getList: vi.fn(), saveList } })

    const bad = await request(app)
      .put('/elfList/dc3')
      .send([{ id: 'x', link: 'javascript:alert(1)' }])
    expect(bad.status).toBe(400)
    expect(saveList).not.toHaveBeenCalled()

    const good = [{ id: 'x', link: 'https://example.com' }]
    expect((await request(app).put('/elfList/dc3').send(good)).status).toBe(200)
    expect(saveList).toHaveBeenCalledWith('dc3', good)
  })
})

describe('routing', () => {
  it('requests no indexing or link following for all responses', async () => {
    const { app, dir } = await setup()
    await fs.mkdir(path.join(dir, 'public'))
    await fs.writeFile(path.join(dir, 'public', 'photo.jpg'), 'image')
    await fs.mkdir(path.join(dir, 'santa'))
    await fs.writeFile(path.join(dir, 'santa', 'index.html'), '<html>santa</html>')

    for (const [url, status] of [
      ['/magic', 200],
      ['/santa/example', 200],
      ['/files/photo.jpg', 200],
      ['/health', 200],
      ['/google', 302],
      ['/api/nope', 404]
    ] as const) {
      const res = await request(app).get(url)
      expect(res.status).toBe(status)
      expect(res.headers['x-robots-tag']).toBe('noindex, nofollow')
    }

    const invalidJson = await request(app)
      .post('/api/messages/james')
      .set('Content-Type', 'application/json')
      .send('{')
    expect(invalidJson.status).toBe(400)
    expect(invalidJson.headers['x-robots-tag']).toBe('noindex, nofollow')
  })

  it('follows custom redirects', async () => {
    const { app } = await setup()
    const res = await request(app).get('/google')
    expect(res.status).toBe(302)
    expect(res.headers.location).toBe('https://google.com')
  })

  it('serves the MSAL bridge page at /auth_callback without COOP or caching', async () => {
    const { app, dir } = await setup()
    await fs.writeFile(path.join(dir, 'web', 'auth-bridge.html'), '<html>bridge</html>')

    const res = await request(app).get('/auth_callback?code=abc')

    expect(res.text).toBe('<html>bridge</html>')
    expect(res.headers['cross-origin-opener-policy']).toBeUndefined()
    expect(res.headers['cache-control']).toBe('no-store')
  })

  it('serves the SPA for client routes and JSON 404s for unknown APIs', async () => {
    const { app } = await setup()
    expect((await request(app).get('/magic')).text).toBe('<html>app</html>')
    const missing = await request(app).get('/api/nope')
    expect(missing.status).toBe(404)
    expect(missing.body).toEqual({ error: 'Not found' })
  })
})

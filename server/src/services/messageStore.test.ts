import fs from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { makeTempDir } from '../test-utils.ts'
import { createMessageStore, validateMessage } from './messageStore.ts'

describe('validateMessage', () => {
  it('accepts and trims a valid message', () => {
    expect(validateMessage({ name: '  Grandma ', message: 'Hello there!' })).toEqual({
      message: { name: 'Grandma', message: 'Hello there!' },
      errors: []
    })
  })

  it('reports every invalid field', () => {
    expect(validateMessage({ name: 'A', message: 'hi' }).errors).toEqual([
      'Please enter a valid name.',
      'Please provide a message.'
    ])
  })

  it('rejects non-string and oversized input', () => {
    expect(validateMessage({ name: ['Bob'], message: 'x'.repeat(10_001) }).errors).toHaveLength(2)
    expect(validateMessage(undefined).errors).toHaveLength(2)
  })
})

describe('createMessageStore', () => {
  it('writes the message to the recipient folder', async () => {
    const dir = await makeTempDir()
    const store = createMessageStore(dir, ['james'])
    const now = new Date('2026-01-02T12:00:00Z')

    await store.save('james', { name: 'Grandma', message: 'Love you' }, now)

    const file = path.join(dir, 'james-messages', `james-message-${now.getTime()}.txt`)
    expect(await fs.readFile(file, 'utf8')).toBe('Author: Grandma\nDate: 1/2/2026\n\nLove you')
  })

  it('refuses unknown recipients', async () => {
    const store = createMessageStore(await makeTempDir(), ['james'])
    await expect(store.save('../etc', { name: 'x', message: 'y' })).rejects.toThrow()
  })
})

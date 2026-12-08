import { describe, expect, it, vi } from 'vitest'
import { createGeminiCardRecognizer, parseTitles, type GeminiOptions } from './cardRecognizer.ts'

const options: GeminiOptions = {
  apiKey: 'key',
  model: 'gemini-test',
  prompt: 'find cards',
  systemPrompt: 'be precise',
  temperature: 0.1,
  topP: 0.1,
  maxOutputTokens: 100
}

const image = { data: Buffer.from('img'), mimeType: 'image/png' }

describe('parseTitles', () => {
  it('parses a JSON array of strings, dropping junk', () => {
    expect(parseTitles('[" Sol Ring ", 3, "", "Island"]')).toEqual(['Sol Ring', 'Island'])
  })

  it.each([undefined, '', 'not json', '{"cards": []}'])('returns null for %j', (text) => {
    expect(parseTitles(text)).toBeNull()
  })
})

describe('createGeminiCardRecognizer', () => {
  it('sends the prompt, config and base64 images', async () => {
    const generate = vi.fn().mockResolvedValue({
      text: '["Sol Ring"]',
      candidates: [{ finishReason: 'STOP' }]
    })

    const result = await createGeminiCardRecognizer(options, generate).recognize([image])

    expect(result).toEqual({ titles: ['Sol Ring'], warning: '' })
    const request = generate.mock.calls[0]![0]
    expect(request.model).toBe('gemini-test')
    expect(request.config.systemInstruction).toBe('be precise')
    expect(request.contents[0].parts).toEqual([
      { text: 'find cards' },
      { inlineData: { data: Buffer.from('img').toString('base64'), mimeType: 'image/png' } }
    ])
  })

  it('warns about truncated or unreadable responses', async () => {
    const generate = vi.fn().mockResolvedValue({
      text: '["Sol Ri',
      candidates: [{ finishReason: 'MAX_TOKENS' }]
    })

    const result = await createGeminiCardRecognizer(options, generate).recognize([image])

    expect(result.titles).toEqual([])
    expect(result.warning).toBe(
      'Could not read card titles from the AI response. AI response finished with reason: MAX_TOKENS.'
    )
  })
})

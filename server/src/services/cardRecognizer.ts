import { GoogleGenAI, type GenerateContentResponse } from '@google/genai'

export interface ImageInput {
  data: Buffer
  mimeType: string
}

export interface RecognitionResult {
  titles: string[]
  /** Non-fatal problems worth surfacing to the user. */
  warning: string
}

export interface CardRecognizer {
  recognize(images: ImageInput[]): Promise<RecognitionResult>
}

export interface GeminiOptions {
  apiKey: string
  model: string
  prompt: string
  systemPrompt?: string
  temperature: number
  topP: number
  maxOutputTokens: number
}

type GenerateContent = (
  request: Parameters<GoogleGenAI['models']['generateContent']>[0]
) => Promise<GenerateContentResponse>

/** Card titles from the model's JSON output; tolerates junk entries but not invalid JSON. */
export function parseTitles(text: string | undefined): string[] | null {
  if (!text) return null
  try {
    const parsed: unknown = JSON.parse(text)
    if (!Array.isArray(parsed)) return null
    return parsed
      .filter((title): title is string => typeof title === 'string')
      .map((title) => title.trim())
      .filter(Boolean)
  } catch {
    return null
  }
}

// https://ai.google.dev/gemini-api/docs/structured-output
const TITLES_SCHEMA = { type: 'array', items: { type: 'string' } }

export function createGeminiCardRecognizer(
  options: GeminiOptions,
  generateContent: GenerateContent = (request) =>
    new GoogleGenAI({ apiKey: options.apiKey }).models.generateContent(request)
): CardRecognizer {
  return {
    async recognize(images) {
      const response = await generateContent({
        model: options.model,
        contents: [
          {
            role: 'user',
            parts: [
              { text: options.prompt },
              ...images.map(({ data, mimeType }) => ({
                inlineData: { data: data.toString('base64'), mimeType }
              }))
            ]
          }
        ],
        config: {
          systemInstruction: options.systemPrompt,
          temperature: options.temperature,
          topP: options.topP,
          maxOutputTokens: options.maxOutputTokens,
          responseMimeType: 'application/json',
          responseJsonSchema: TITLES_SCHEMA
        }
      })

      const warnings: string[] = []
      const finishReason = response.candidates?.[0]?.finishReason
      if (finishReason && finishReason !== 'STOP') {
        warnings.push(`AI response finished with reason: ${finishReason}.`)
      }

      const titles = parseTitles(response.text)
      if (!titles) {
        console.error('Unparseable AI response:', response.text)
        warnings.unshift('Could not read card titles from the AI response.')
      }

      return { titles: titles ?? [], warning: warnings.join(' ') }
    }
  }
}

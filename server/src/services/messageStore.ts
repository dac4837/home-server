import fs from 'node:fs/promises'
import path from 'node:path'
import { settings } from '../config.ts'

export interface Message {
  name: string
  message: string
}

const { nameLength, messageLength } = settings.messages

function hasLength(value: unknown, { min, max }: { min: number; max: number }): value is string {
  if (typeof value !== 'string') return false
  const length = value.trim().length
  return length >= min && length <= max
}

/** Validates a message submission, returning user-facing errors (empty when valid). */
export function validateMessage(body: unknown): { message?: Message; errors: string[] } {
  const { name, message } = (body ?? {}) as Record<string, unknown>
  const errors: string[] = []
  if (!hasLength(name, nameLength)) errors.push('Please enter a valid name.')
  if (!hasLength(message, messageLength)) errors.push('Please provide a message.')

  if (errors.length || typeof name !== 'string' || typeof message !== 'string') return { errors }
  return { message: { name: name.trim(), message }, errors }
}

export interface MessageStore {
  readonly recipients: readonly string[]
  save(recipient: string, message: Message, now?: Date): Promise<void>
}

/** Saves each message as a text file in `<baseDir>/<recipient>-messages/`. */
export function createMessageStore(baseDir: string, recipients: readonly string[]): MessageStore {
  return {
    recipients,
    async save(recipient, { name, message }, now = new Date()) {
      if (!recipients.includes(recipient)) throw new Error(`Unknown recipient: ${recipient}`)

      const dir = path.join(baseDir, `${recipient}-messages`)
      await fs.mkdir(dir, { recursive: true })

      const fileName = `${recipient}-message-${now.getTime()}.txt`
      const content = `Author: ${name}\nDate: ${now.toLocaleDateString('en-US')}\n\n${message}`
      await fs.writeFile(path.join(dir, fileName), content, { flag: 'wx' })
    }
  }
}

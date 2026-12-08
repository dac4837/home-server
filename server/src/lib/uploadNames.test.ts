import { describe, expect, it } from 'vitest'
import { buildUploadFileName, sanitizeBaseName } from './uploadNames.ts'

describe('sanitizeBaseName', () => {
  it('replaces spaces and strips unsafe characters', () => {
    expect(sanitizeBaseName('my <cool> photo!')).toBe('my_cool_photo')
  })

  it('strips leading dots so uploads cannot be hidden files', () => {
    expect(sanitizeBaseName('..htaccess')).toBe('htaccess')
  })

  it('falls back to "upload" when nothing is left', () => {
    expect(sanitizeBaseName('???')).toBe('upload')
  })
})

describe('buildUploadFileName', () => {
  it('appends a timestamp and keeps a safe extension', () => {
    expect(buildUploadFileName('Holiday Pic.JPG', 1700)).toBe('Holiday_Pic_1700.jpg')
  })

  it('drops suspicious extensions', () => {
    expect(buildUploadFileName('evil.<script>', 1)).toBe('evil_1')
  })

  it('cannot escape the upload directory', () => {
    expect(buildUploadFileName('../../etc/passwd', 1)).toBe('passwd_1')
  })
})

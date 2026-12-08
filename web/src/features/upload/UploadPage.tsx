import type { UploadResponse } from '@home/shared'
import { useState, type FormEvent } from 'react'
import { describeError, requestJson } from '../../api/http.ts'
import { Alert } from '../../components/Alert.tsx'

type Status =
  | { kind: 'idle' }
  | { kind: 'uploading' }
  | { kind: 'done'; filename: string }
  | { kind: 'error'; message: string }

async function uploadFile(file: File): Promise<UploadResponse> {
  const body = new FormData()
  body.append('file', file)
  return requestJson<UploadResponse>('/api/uploads', { method: 'POST', body })
}

export function UploadPage() {
  const [file, setFile] = useState<File | null>(null)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })

  const uploading = status.kind === 'uploading'

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!file) return
    setStatus({ kind: 'uploading' })
    try {
      const { filename } = await uploadFile(file)
      setStatus({ kind: 'done', filename })
      setFile(null)
      ;(event.target as HTMLFormElement).reset()
    } catch (err) {
      setStatus({ kind: 'error', message: describeError(err) })
    }
  }

  return (
    <div className="py-4">
      <h1 className="text-center">File upload</h1>
      <Alert variant="warning">{status.kind === 'uploading' && 'Uploading...'}</Alert>
      <Alert variant="success">{status.kind === 'done' && 'Success!'}</Alert>
      <Alert variant="danger">{status.kind === 'error' && `Error: ${status.message}`}</Alert>
      <form onSubmit={submit}>
        <input
          className="form-control mb-2"
          type="file"
          aria-label="File to upload"
          disabled={uploading}
          onChange={(e) => {
            setStatus({ kind: 'idle' })
            setFile(e.target.files?.[0] ?? null)
          }}
        />
        <button className="btn btn-primary" type="submit" disabled={!file || uploading}>
          Upload
        </button>
      </form>
    </div>
  )
}

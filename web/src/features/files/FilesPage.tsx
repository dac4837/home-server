import type { FileEntry } from '@home/shared'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { saveBlob } from '../../api/download.ts'
import { ApiError } from '../../api/http.ts'
import { Alert } from '../../components/Alert.tsx'
import { Spinner } from '../../components/Spinner.tsx'
import { downloadSecureFile, listSecureFiles } from './filesApi.ts'
import { formatBytes } from './formatBytes.ts'

function FileErrorMessage({ error }: { error: unknown }) {
  if (error instanceof ApiError && error.status === 403) {
    return <>If this is your first time here, contact the site admin for access.</>
  }
  if (error instanceof ApiError && error.status === 401) {
    return (
      <>
        Your session expired. <Link to="/logout?expired=true">Log out</Link> and sign in again.
      </>
    )
  }
  return <>{error instanceof ApiError ? error.message : 'Something went wrong.'}</>
}

function FileRow({
  file,
  downloading,
  onDownload
}: {
  file: FileEntry
  downloading: boolean
  onDownload: (name: string) => void
}) {
  return (
    <li className="list-group-item d-flex flex-wrap align-items-center gap-2">
      <span className="flex-grow-1 text-break">{file.name}</span>
      <small className="text-muted">{formatBytes(file.size)}</small>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        disabled={downloading}
        onClick={() => onDownload(file.name)}
      >
        {downloading ? (
          <>
            <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
            Downloading...
          </>
        ) : (
          'Download'
        )}
      </button>
    </li>
  )
}

export function FilesPage() {
  const [files, setFiles] = useState<FileEntry[] | null>(null)
  const [downloading, setDownloading] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    listSecureFiles().then(setFiles, (err: unknown) => {
      setError(err)
      setFiles([])
    })
  }, [])

  const download = async (name: string) => {
    setError(null)
    setDownloading(name)
    try {
      saveBlob(await downloadSecureFile(name), name)
    } catch (err) {
      setError(err)
    } finally {
      setDownloading(null)
    }
  }

  if (!files) return <Spinner label="Loading files..." />

  return (
    <div className="py-4">
      <h1 className="mb-4">Files</h1>
      <Alert variant="danger" onDismiss={() => setError(null)}>
        {error ? <FileErrorMessage error={error} /> : null}
      </Alert>
      {files.length === 0 ? (
        <p className="text-muted">No files available.</p>
      ) : (
        <ul className="list-group">
          {files.map((file) => (
            <FileRow
              key={file.name}
              file={file}
              downloading={downloading === file.name}
              onDownload={download}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

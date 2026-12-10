import { useState, type FormEvent } from 'react'
import { MAX_DECK_PHOTOS } from '@home/shared'

export function PhotoUploadForm({
  busy,
  onSubmit
}: {
  busy: boolean
  onSubmit: (photos: File[]) => void
}) {
  const [photos, setPhotos] = useState<File[]>([])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit(photos)
  }

  return (
    <form onSubmit={submit} className="mb-3">
      <div className="mb-3 w-75">
        <label htmlFor="photoFiles" className="form-label">
          Upload 1-{MAX_DECK_PHOTOS} photos
        </label>
        <input
          id="photoFiles"
          type="file"
          accept="image/*"
          multiple
          className="form-control"
          onChange={(e) => setPhotos(Array.from(e.target.files ?? []).slice(0, MAX_DECK_PHOTOS))}
        />
        <div className="form-text">
          Select up to {MAX_DECK_PHOTOS} images. Submit sends them to the server to detect card
          titles.
        </div>
        {photos.length > 0 && (
          <div className="form-text mt-2">Selected: {photos.map((p) => p.name).join(', ')}</div>
        )}
      </div>
      <button type="submit" className="btn btn-primary" disabled={busy || photos.length === 0}>
        Submit Photos
      </button>
    </form>
  )
}

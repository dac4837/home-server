import { useState } from 'react'
import { thumbnailUrl } from '../deckFile.ts'

/** Small card image that shows the full-size image while hovered (loaded only on hover). */
export function CardThumbnail({ src, alt }: { src: string; alt: string }) {
  const [hovered, setHovered] = useState(false)
  return (
    <div className="position-relative d-inline-block">
      <img
        src={thumbnailUrl(src)}
        alt={alt}
        className="card-thumb"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      />
      {hovered && <img src={src} alt="" className="card-thumb-preview" />}
    </div>
  )
}

import { useState } from 'react'

/** Small card image that shows the full-size image while hovered or focused. */
export function CardThumbnail({ src, alt }: { src: string; alt: string }) {
  const [hovered, setHovered] = useState(false)
  return (
    <div className="position-relative d-inline-block">
      <img
        src={src}
        alt={alt}
        className="card-thumb"
        tabIndex={0}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
      />
      {hovered && <img src={src} alt="" className="card-thumb-preview" />}
    </div>
  )
}

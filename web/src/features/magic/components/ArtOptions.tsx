import { getCardImages, hostedCardImages, type ScryfallCard } from '@home/shared'
import { useEffect, useState } from 'react'
import type { Card, CardFace } from '../deck/model.ts'
import { searchPrintings } from '../magicApi.ts'

type State =
  { status: 'loading' } | { status: 'loaded'; printings: ScryfallCard[] } | { status: 'error' }

// previews come straight from Scryfall; only the printing picked uses (and uploads) our copy
function toCardFace(printing: ScryfallCard): CardFace | null {
  const images = hostedCardImages(printing)
  return images && { name: printing.name, ...images }
}

/** Grid of alternate printings for a card; picking one swaps the card's art. Key it by card. */
export function ArtOptions({ card, onSelect }: { card: Card; onSelect: (art: CardFace) => void }) {
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    searchPrintings(card.name, controller.signal).then(
      (printings) => setState({ status: 'loaded', printings }),
      (err: unknown) => {
        if (!controller.signal.aborted) {
          console.error('Art search failed', err)
          setState({ status: 'error' })
        }
      }
    )
    return () => controller.abort()
  }, [card.name])

  return (
    <div className="card p-3">
      <h5 className="mb-3">Art Options for: {card.name}</h5>
      {state.status === 'loading' && <p className="text-muted">Loading art options...</p>}
      {state.status === 'error' && <p className="text-danger">Failed to load art options</p>}
      {state.status === 'loaded' && state.printings.length === 0 && (
        <p className="text-muted">No alt art found</p>
      )}
      {state.status === 'loaded' && (
        <div className="d-grid gap-2" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
          {state.printings.map((printing) => {
            const preview = getCardImages(printing, 'normal')
            const face = toCardFace(printing)
            if (!preview || !face) return null
            return (
              <button
                key={printing.id}
                type="button"
                className="art-option"
                onClick={() => onSelect(face)}
              >
                <img src={preview.front} alt={printing.name} loading="lazy" />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

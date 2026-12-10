import { saveBlob } from '../../../api/download.ts'
import type { Deck } from '../deck/model.ts'
import { deckToJson, exportFileName } from '../deckFile.ts'

export function DeckActions({
  deck,
  sourceName,
  onCopied
}: {
  deck: Deck
  sourceName: string | null
  onCopied: () => void
}) {
  const download = () =>
    saveBlob(new Blob([deckToJson(deck)], { type: 'application/json' }), exportFileName(sourceName))

  const copy = async () => {
    await navigator.clipboard.writeText(deckToJson(deck))
    onCopied()
  }

  return (
    <div className="d-flex gap-2 mb-3">
      <button type="button" className="btn btn-primary" onClick={download}>
        Download Deck JSON
      </button>
      <button type="button" className="btn btn-primary" onClick={() => void copy()}>
        Copy to Clipboard
      </button>
    </div>
  )
}

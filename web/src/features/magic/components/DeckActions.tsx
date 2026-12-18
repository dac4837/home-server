import { saveBlob } from '../../../api/download.ts'
import type { Deck } from '../deck/model.ts'
import { deckToJson, exportFileName } from '../deckFile.ts'

export function DeckActions({
  deck,
  deckName,
  onDeckNameChange,
  onCopied
}: {
  deck: Deck
  deckName: string
  onDeckNameChange: (name: string) => void
  onCopied: () => void
}) {
  const download = () =>
    saveBlob(new Blob([deckToJson(deck)], { type: 'application/json' }), exportFileName(deckName))

  const copy = async () => {
    await navigator.clipboard.writeText(deckToJson(deck))
    onCopied()
  }

  return (
    <div className="mb-3">
      <div className="mb-2 w-75">
        <label htmlFor="deckName" className="form-label">
          Deck name (optional)
        </label>
        <input
          id="deckName"
          className="form-control"
          value={deckName}
          onChange={(e) => onDeckNameChange(e.target.value)}
        />
        <div className="form-text">Used as the name of the downloaded file</div>
      </div>
      <div className="d-flex gap-2">
        <button type="button" className="btn btn-primary" onClick={download}>
          Download Deck JSON
        </button>
        <button type="button" className="btn btn-primary" onClick={() => void copy()}>
          Copy to Clipboard
        </button>
      </div>
    </div>
  )
}

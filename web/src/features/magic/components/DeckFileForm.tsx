export function DeckFileForm({ onFile }: { onFile: (file: File) => void }) {
  return (
    <div className="mb-3 w-75">
      <label htmlFor="deckFile" className="form-label">
        Upload deck JSON
      </label>
      <input
        id="deckFile"
        type="file"
        accept="application/json,.json"
        className="form-control"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onFile(file)
        }}
      />
    </div>
  )
}

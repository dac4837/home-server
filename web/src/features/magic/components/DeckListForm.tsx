import { useState, type FormEvent } from 'react'

export function DeckListForm({
  busy,
  onSubmit
}: {
  busy: boolean
  onSubmit: (list: string) => void
}) {
  const [list, setList] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit(list)
  }

  return (
    <form onSubmit={submit} className="mb-3">
      <div className="mb-3 w-75">
        <label htmlFor="deckList" className="form-label">
          Deck list
        </label>
        <div id="deckListHelp" className="form-text mt-0 mb-1">
          Paste a list exported from TappedOut, Wizards articles, Moxfield, MTGGoldfish, mtg.wtf,
          Archidekt, or your own custom list here (multiple formats supported)
        </div>
        <textarea
          id="deckList"
          className="form-control font-monospace"
          rows={12}
          placeholder="Paste decklist here. No need to edit"
          aria-describedby="deckListHelp"
          value={list}
          onChange={(e) => setList(e.target.value)}
        />
      </div>
      <button type="submit" className="btn btn-primary" disabled={busy || !list.trim()}>
        Build Deck
      </button>
    </form>
  )
}

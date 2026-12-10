import { useState } from 'react'
import { describeError } from '../../api/http.ts'
import { Alert } from '../../components/Alert.tsx'
import { Spinner } from '../../components/Spinner.tsx'
import { DeckActions } from './components/DeckActions.tsx'
import { DeckEditor } from './components/DeckEditor.tsx'
import { DeckFileForm } from './components/DeckFileForm.tsx'
import { PhotoUploadForm } from './components/PhotoUploadForm.tsx'
import { SourceSelector, type DeckSource } from './components/SourceSelector.tsx'
import { deckFromList, type Deck } from './deck/model.ts'
import { DeckFormatError } from './deck/tabletop.ts'
import { readDeckFile } from './deckFile.ts'
import { deckFromPhotos } from './magicApi.ts'

type Notice = { variant: 'success' | 'warning' | 'danger'; text: string } | null

/** Builds Tabletop Simulator deck files for Magic: The Gathering. */
export function MagicPage() {
  const [source, setSource] = useState<DeckSource>('photos')
  const [deck, setDeck] = useState<Deck | null>(null)
  const [sourceName, setSourceName] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const [busy, setBusy] = useState(false)

  const loadPhotos = async (photos: File[]) => {
    setNotice(null)
    setBusy(true)
    try {
      const result = await deckFromPhotos(photos)
      if (!result.deck) {
        setNotice({ variant: 'danger', text: result.message || 'No cards found in the photos' })
        return
      }
      setDeck(deckFromList(result.deck))
      setSourceName(null)
      setNotice(
        result.message
          ? { variant: 'warning', text: result.message }
          : { variant: 'success', text: 'Deck generated from photos' }
      )
    } catch (err) {
      setNotice({ variant: 'danger', text: describeError(err, 'Failed to upload photos') })
    } finally {
      setBusy(false)
    }
  }

  const loadFile = async (file: File) => {
    setNotice(null)
    try {
      setDeck(await readDeckFile(file))
      setSourceName(file.name)
      setNotice({ variant: 'success', text: `Loaded deck from ${file.name}` })
    } catch (err) {
      console.error('Deck file error', err)
      const text = err instanceof DeckFormatError ? err.message : 'Failed to read deck file'
      setNotice({ variant: 'danger', text })
    }
  }

  return (
    <div className="py-4">
      <h1 className="text-center">Magic Object Downloader</h1>

      <SourceSelector
        value={source}
        onChange={(next) => {
          setNotice(null)
          setSource(next)
        }}
      />
      {source === 'photos' && (
        <PhotoUploadForm busy={busy} onSubmit={(photos) => void loadPhotos(photos)} />
      )}
      {source === 'file' && <DeckFileForm onFile={(file) => void loadFile(file)} />}

      {busy && <Spinner overlay />}
      <Alert variant={notice?.variant ?? 'success'} onDismiss={() => setNotice(null)}>
        {notice?.variant === 'danger' ? `Error: ${notice.text}` : notice?.text}
      </Alert>

      {deck && (
        <>
          <DeckActions
            deck={deck}
            sourceName={sourceName}
            onCopied={() =>
              setNotice({ variant: 'success', text: 'Deck JSON copied to clipboard' })
            }
          />
          <DeckEditor
            deck={deck}
            onChange={(next, message) => {
              setDeck(next)
              setNotice({ variant: 'success', text: message })
            }}
          />
        </>
      )}
    </div>
  )
}

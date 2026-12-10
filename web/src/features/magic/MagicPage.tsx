import { useState } from 'react'
import type { DeckList } from '@home/shared'
import { describeError } from '../../api/http.ts'
import { Alert } from '../../components/Alert.tsx'
import { Spinner } from '../../components/Spinner.tsx'
import { DeckActions } from './components/DeckActions.tsx'
import { DeckEditor } from './components/DeckEditor.tsx'
import { DeckFileForm } from './components/DeckFileForm.tsx'
import { DeckListForm } from './components/DeckListForm.tsx'
import { PhotoUploadForm } from './components/PhotoUploadForm.tsx'
import { SourceSelector, type DeckSource } from './components/SourceSelector.tsx'
import { deckFromList, type Deck } from './deck/model.ts'
import { DeckFormatError } from './deck/tabletop.ts'
import { deckNameFromFile, readDeckFile } from './deckFile.ts'
import { deckFromPastedList, deckFromPhotos } from './magicApi.ts'

type Notice = { variant: 'success' | 'warning' | 'danger'; text: string } | null

interface ServerDeck {
  deck: DeckList | null
  /** The deck's title, if the source had one. */
  name?: string
  /** Problems worth showing the user, e.g. cards that weren't found. */
  message: string
}

/** Notice texts for a deck the server builds. */
interface BuildTexts {
  built: string
  empty: string
  failed: string
  /** How to show the server's message when a deck was still built. */
  messageVariant: 'warning' | 'danger'
}

/** Builds Tabletop Simulator deck files for Magic: The Gathering. */
export function MagicPage() {
  const [source, setSource] = useState<DeckSource>('list')
  const [deck, setDeck] = useState<Deck | null>(null)
  const [deckName, setDeckName] = useState('')
  const [notice, setNotice] = useState<Notice>(null)
  const [busy, setBusy] = useState(false)

  const buildDeck = async (fetchDeck: () => Promise<ServerDeck>, texts: BuildTexts) => {
    setNotice(null)
    setBusy(true)
    try {
      const result = await fetchDeck()
      if (!result.deck) {
        setNotice({ variant: 'danger', text: result.message || texts.empty })
        return
      }
      setDeck(deckFromList(result.deck))
      setDeckName(result.name ?? '')
      setNotice(
        result.message
          ? { variant: texts.messageVariant, text: result.message }
          : { variant: 'success', text: texts.built }
      )
    } catch (err) {
      setNotice({ variant: 'danger', text: describeError(err, texts.failed) })
    } finally {
      setBusy(false)
    }
  }

  const loadList = (list: string) =>
    buildDeck(() => deckFromPastedList(list), {
      built: 'Deck generated from the deck list',
      empty: 'None of the cards were found',
      failed: 'Failed to build the deck',
      messageVariant: 'danger'
    })

  const loadPhotos = (photos: File[]) =>
    buildDeck(() => deckFromPhotos(photos), {
      built: 'Deck generated from photos',
      empty: 'No cards found in the photos',
      failed: 'Failed to upload photos',
      messageVariant: 'warning'
    })

  const loadFile = async (file: File) => {
    setNotice(null)
    try {
      setDeck(await readDeckFile(file))
      setDeckName(deckNameFromFile(file.name))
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
      {source === 'list' && <DeckListForm busy={busy} onSubmit={(list) => void loadList(list)} />}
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
            deckName={deckName}
            onDeckNameChange={setDeckName}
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

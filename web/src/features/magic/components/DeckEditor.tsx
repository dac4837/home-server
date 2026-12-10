import { useState } from 'react'
import {
  PILES,
  addCards,
  changeArt,
  findCard,
  pileTitle,
  removeCard,
  updateCard,
  type Card,
  type CardFace,
  type Deck
} from '../deck/model.ts'
import { ArtOptions } from './ArtOptions.tsx'
import { CardForm, type CardFormValues } from './CardForm.tsx'
import { CardRow } from './CardRow.tsx'

type Panel =
  | { kind: 'none' }
  | { kind: 'add' }
  | { kind: 'edit'; cardId: string }
  | { kind: 'art'; cardId: string }

const NEW_CARD: CardFormValues = { name: '', front: '', back: '', pile: 'mainboard', quantity: 1 }

const toFace = ({ name, front, back }: CardFormValues): CardFace => ({
  name,
  front,
  back: back || undefined
})

interface DeckEditorProps {
  deck: Deck
  /** Called with the edited deck and a confirmation message. */
  onChange: (deck: Deck, message: string) => void
}

export function DeckEditor({ deck, onChange }: DeckEditorProps) {
  const [panel, setPanel] = useState<Panel>({ kind: 'none' })
  const close = () => setPanel({ kind: 'none' })

  const selected =
    panel.kind === 'edit' || panel.kind === 'art' ? findCard(deck, panel.cardId) : null

  const addCard = (values: CardFormValues) => {
    onChange(
      addCards(deck, values.pile, toFace(values), values.quantity),
      `Added "${values.name}" to ${pileTitle(values.pile)}`
    )
    close()
  }

  const saveCard = (cardId: string) => (values: CardFormValues) => {
    onChange(
      updateCard(deck, cardId, toFace(values), values.pile),
      `Updated "${values.name}" in ${pileTitle(values.pile)}`
    )
    close()
  }

  const selectArt = (cardId: string) => (art: CardFace) => {
    onChange(changeArt(deck, cardId, art), `Updated art for "${art.name}"`)
    close()
  }

  const remove = (card: Card) => {
    if ('cardId' in panel && panel.cardId === card.id) close()
    onChange(removeCard(deck, card.id), `Removed "${card.name}"`)
  }

  return (
    <div>
      <h2>Deck Preview</h2>
      <div className="d-flex gap-3">
        <div className="flex-grow-1">
          <button
            type="button"
            className="btn btn-secondary mb-2"
            onClick={() => setPanel({ kind: 'add' })}
          >
            Add Card
          </button>
          {PILES.filter(({ id }) => deck[id].length > 0).map(({ id, title }) => (
            <section key={id} className="mb-4">
              <h4>
                {title} <small className="text-muted">({deck[id].length})</small>
              </h4>
              <ul className="list-unstyled">
                {deck[id].map((card) => (
                  <CardRow
                    key={card.id}
                    card={card}
                    onEdit={(c) => setPanel({ kind: 'edit', cardId: c.id })}
                    onArtOptions={(c) => setPanel({ kind: 'art', cardId: c.id })}
                    onRemove={remove}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>

        {panel.kind !== 'none' && (
          <aside className="deck-side-panel">
            <button type="button" className="btn btn-secondary mb-2" onClick={close}>
              Close
            </button>
            {panel.kind === 'add' && (
              <CardForm
                key="add"
                mode="add"
                initial={NEW_CARD}
                onSubmit={addCard}
                onCancel={close}
              />
            )}
            {panel.kind === 'edit' && selected && (
              <CardForm
                key={panel.cardId}
                mode="edit"
                initial={{
                  ...NEW_CARD,
                  ...selected.card,
                  back: selected.card.back ?? '',
                  pile: selected.pile
                }}
                onSubmit={saveCard(panel.cardId)}
                onCancel={close}
              />
            )}
            {panel.kind === 'art' && selected && (
              <ArtOptions
                key={panel.cardId}
                card={selected.card}
                onSelect={selectArt(panel.cardId)}
              />
            )}
          </aside>
        )}
      </div>
    </div>
  )
}

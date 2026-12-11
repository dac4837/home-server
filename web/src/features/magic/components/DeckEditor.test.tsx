import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { emptyDeck, newCard, type Deck } from '../deck/model.ts'
import { DeckEditor } from './DeckEditor.tsx'

function Harness({ initial }: { initial: Deck }) {
  const [deck, setDeck] = useState(initial)
  const [message, setMessage] = useState('')
  return (
    <>
      <output>{message}</output>
      <DeckEditor
        deck={deck}
        onChange={(next, msg) => {
          setDeck(next)
          setMessage(msg)
        }}
      />
    </>
  )
}

const pile = (title: string) =>
  screen.getByRole('heading', { name: new RegExp(title) }).closest('section')!

describe('DeckEditor', () => {
  it('adds basic lands from the quick picks', async () => {
    render(<Harness initial={emptyDeck()} />)

    await userEvent.click(screen.getByRole('button', { name: 'Add Card' }))
    await userEvent.click(screen.getByRole('button', { name: 'Island' }))
    await userEvent.clear(screen.getByLabelText('Quantity'))
    await userEvent.type(screen.getByLabelText('Quantity'), '3')
    await userEvent.click(
      within(screen.getByRole('complementary')).getByRole('button', { name: 'Add Card' })
    )

    expect(screen.getByRole('status')).toHaveTextContent('Added "Island" to Mainboard')
    expect(within(pile('Mainboard')).getAllByText('Island')).toHaveLength(3)
  })

  it('adds a double-sided card to the sideboard with a flippable copy', async () => {
    render(<Harness initial={emptyDeck()} />)

    await userEvent.click(screen.getByRole('button', { name: 'Add Card' }))
    await userEvent.type(screen.getByLabelText('Name'), 'Delver of Secrets')
    await userEvent.type(screen.getByLabelText('Front image URL'), 'front.jpg')
    await userEvent.type(screen.getByLabelText('Back image URL (optional)'), 'back.jpg')
    await userEvent.selectOptions(screen.getByLabelText('Pile'), 'Sideboard')
    expect(screen.getByText(/A double-sided copy will also be added/)).toBeInTheDocument()
    await userEvent.click(
      within(screen.getByRole('complementary')).getByRole('button', { name: 'Add Card' })
    )

    expect(screen.getByRole('status')).toHaveTextContent('Added "Delver of Secrets" to Sideboard')
    expect(within(pile('Sideboard')).queryByAltText('Delver of Secrets back')).toBeNull()
    expect(within(pile('Double-sided')).getByAltText('Delver of Secrets back')).toBeInTheDocument()
  })

  it('requires a name and front image', async () => {
    render(<Harness initial={emptyDeck()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Add Card' }))
    await userEvent.click(
      within(screen.getByRole('complementary')).getByRole('button', { name: 'Add Card' })
    )
    expect(screen.getByText('Name and front image are required')).toBeInTheDocument()
  })

  it('moves a card to another pile when edited', async () => {
    const deck = { ...emptyDeck(), mainboard: [newCard({ name: 'Atraxa', front: 'a.jpg' })] }
    render(<Harness initial={deck} />)

    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    await userEvent.selectOptions(screen.getByLabelText('Pile'), 'Commander')
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    expect(within(pile('Commander')).getByText('Atraxa')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /Mainboard/ })).not.toBeInTheDocument()
  })

  it('lists the Commander pile first', () => {
    const deck: Deck = {
      ...emptyDeck(),
      mainboard: [newCard({ name: 'Island', front: 'i.jpg' })],
      sideboard: [newCard({ name: 'Negate', front: 'n.jpg' })],
      commander: [newCard({ name: 'Atraxa', front: 'a.jpg' })],
      tokens: [newCard({ name: 'Treasure', front: 't.jpg' })]
    }
    render(<Harness initial={deck} />)

    const titles = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    expect(titles).toEqual(['Commander (1)', 'Mainboard (1)', 'Sideboard (1)', 'Tokens (1)'])
  })

  it('removes a card', async () => {
    const deck = { ...emptyDeck(), tokens: [newCard({ name: 'Treasure', front: 't.jpg' })] }
    render(<Harness initial={deck} />)

    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))

    expect(screen.getByRole('status')).toHaveTextContent('Removed "Treasure"')
    expect(screen.queryByText('Treasure', { selector: 'span' })).not.toBeInTheDocument()
  })
})

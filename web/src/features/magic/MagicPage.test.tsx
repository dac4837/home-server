import type { DeckListResponse } from '@home/shared'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MagicPage } from './MagicPage.tsx'

const json = (body: object, status = 200) => new Response(JSON.stringify(body), { status })

const pile = (title: string) =>
  screen.getByRole('heading', { name: new RegExp(title) }).closest('section')!

async function pasteList(list: string) {
  await userEvent.click(screen.getByLabelText('Deck list'))
  await userEvent.paste(list)
  await userEvent.click(screen.getByRole('button', { name: 'Build Deck' }))
}

afterEach(() => vi.unstubAllGlobals())

describe('MagicPage', () => {
  it('starts on the deck list tab', () => {
    render(<MagicPage />)
    expect(screen.getByRole('button', { name: 'A deck list' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(screen.getByRole('button', { name: 'Build Deck' })).toBeDisabled()
  })

  it('builds a deck from a pasted list and reports missing cards', async () => {
    const response: DeckListResponse = {
      message: 'Could not find: Notacard.',
      deck: {
        commanders: [],
        mainBoard: [{ name: 'Shock', front: 'shock.jpg', quantity: 2 }],
        sideBoard: [
          {
            name: 'Shatterskull Smashing // Shatterskull, the Hammer Pass',
            front: 'front.jpg',
            back: 'back.jpg',
            quantity: 1
          }
        ],
        tokens: []
      }
    }
    const fetch = vi.fn().mockResolvedValue(json(response))
    vi.stubGlobal('fetch', fetch)
    render(<MagicPage />)

    await pasteList('2 Shock\n1 Notacard\n\nSideboard\n1 Shatterskull Smashing')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Could not find: Notacard.')
    expect(alert).toHaveClass('alert-danger')
    expect(fetch).toHaveBeenCalledWith(
      '/api/magic/deck-from-list',
      expect.objectContaining({
        body: JSON.stringify({ list: '2 Shock\n1 Notacard\n\nSideboard\n1 Shatterskull Smashing' })
      })
    )
    expect(within(pile('Mainboard')).getAllByText('Shock')).toHaveLength(2)
    expect(within(pile('Sideboard')).getByText(/Shatterskull Smashing/)).toBeInTheDocument()
    expect(within(pile('Double-sided')).getByAltText(/back$/)).toBeInTheDocument()
  })

  it('shows server errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ error: 'No cards found' }, 400)))
    render(<MagicPage />)

    await pasteList('Shock')

    expect(await screen.findByRole('alert')).toHaveTextContent('Error: No cards found')
    expect(screen.queryByRole('heading', { name: 'Deck Preview' })).not.toBeInTheDocument()
  })
})

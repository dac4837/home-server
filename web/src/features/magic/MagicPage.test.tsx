import type { DeckResponse } from '@home/shared'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { saveBlob } from '../../api/download.ts'
import { emptyDeck, newCard } from './deck/model.ts'
import { toTabletop } from './deck/tabletop.ts'
import { MagicPage } from './MagicPage.tsx'

vi.mock('../../api/download.ts', () => ({ saveBlob: vi.fn() }))

const json = (body: object, status = 200) => new Response(JSON.stringify(body), { status })

const pile = (title: string) =>
  screen.getByRole('heading', { name: new RegExp(title) }).closest('section')!

async function pasteList(list: string) {
  await userEvent.click(screen.getByLabelText('Deck list'))
  await userEvent.paste(list)
  await userEvent.click(screen.getByRole('button', { name: 'Build Deck' }))
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.mocked(saveBlob).mockClear()
})

const oneCardDeck: DeckResponse = {
  message: '',
  deck: {
    commanders: [],
    mainBoard: [{ name: 'Shock', front: 'shock.jpg', quantity: 1 }],
    sideBoard: [],
    tokens: []
  }
}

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
    const response: DeckResponse = {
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

  describe('deck name', () => {
    const downloadedName = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Download Deck JSON' }))
      return vi.mocked(saveBlob).mock.calls[0]![1]
    }

    it('only shows up once a deck is loaded', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(oneCardDeck)))
      render(<MagicPage />)
      expect(screen.queryByLabelText('Deck name (optional)')).not.toBeInTheDocument()

      await pasteList('1 Shock')

      expect(await screen.findByLabelText('Deck name (optional)')).toHaveValue('')
    })

    it('downloads using the typed name with invalid characters removed', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(oneCardDeck)))
      render(<MagicPage />)
      await pasteList('1 Shock')

      await userEvent.type(await screen.findByLabelText('Deck name (optional)'), 'Burn: v2?')

      expect(await downloadedName()).toBe('Burn v2.json')
    })

    it('falls back to deck-<date> when left blank', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(oneCardDeck)))
      render(<MagicPage />)
      await pasteList('1 Shock')
      await screen.findByLabelText('Deck name (optional)')

      expect(await downloadedName()).toMatch(/^deck-\d+\.json$/)
    })

    it('is filled in from the list when it has a name', async () => {
      const named = { ...oneCardDeck, name: 'Challenger Deck 2021: Mono-Red Aggro' }
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(named)))
      render(<MagicPage />)

      await pasteList('Name Challenger Deck 2021: Mono-Red Aggro\n1 Shock')

      expect(await screen.findByLabelText('Deck name (optional)')).toHaveValue(
        'Challenger Deck 2021: Mono-Red Aggro'
      )
      expect(await downloadedName()).toBe('Challenger Deck 2021 Mono-Red Aggro.json')
    })

    it('is filled in from the file name for an existing deck file', async () => {
      render(<MagicPage />)
      await userEvent.click(screen.getByRole('button', { name: 'An existing deck file' }))
      const save = toTabletop(
        { ...emptyDeck(), tokens: [newCard({ name: 'Clue', front: 'c' })] },
        'https://example.com'
      )
      const file = new File([JSON.stringify(save)], 'My Saved Deck.json', {
        type: 'application/json'
      })

      await userEvent.upload(screen.getByLabelText('Upload deck JSON'), file)

      expect(await screen.findByLabelText('Deck name (optional)')).toHaveValue('My Saved Deck')
      expect(await downloadedName()).toBe('My Saved Deck.json')
    })
  })
})

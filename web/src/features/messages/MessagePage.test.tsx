import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MessagePage } from './MessagePage.tsx'

const renderPage = () =>
  render(<MessagePage recipient="james" title="Hi James" placeholder="Say hi" />)

async function fillAndSubmit() {
  await userEvent.type(screen.getByLabelText('Your name'), 'Grandma')
  await userEvent.type(screen.getByLabelText('Message'), 'Love you lots')
  await userEvent.click(screen.getByRole('button', { name: 'Submit' }))
}

afterEach(() => vi.unstubAllGlobals())

describe('MessagePage', () => {
  it('posts the message and clears the form', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 201 }))
    vi.stubGlobal('fetch', fetch)
    renderPage()

    await fillAndSubmit()

    expect(await screen.findByText('Success!')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      '/api/messages/james',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ name: 'Grandma', message: 'Love you lots' })
      })
    )
    expect(screen.getByLabelText('Your name')).toHaveValue('')
  })

  it('locks the form while the message is being sent', async () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})))
    renderPage()

    await fillAndSubmit()

    expect(screen.getByLabelText('Your name')).toBeDisabled()
    expect(screen.getByLabelText('Message')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled()
  })

  it('shows the server error message', async () => {
    const body = JSON.stringify({ error: 'Please provide a message.' })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 400 })))
    renderPage()

    await fillAndSubmit()

    expect(await screen.findByText('Error: Please provide a message.')).toBeInTheDocument()
  })
})

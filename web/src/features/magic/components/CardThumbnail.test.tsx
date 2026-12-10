import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { CardThumbnail } from './CardThumbnail.tsx'

describe('CardThumbnail', () => {
  it('shows the full-size preview on keyboard focus as well as hover', async () => {
    const { container } = render(<CardThumbnail src="https://x/large/a.jpg" alt="Island" />)
    const previews = () => container.querySelectorAll('.card-thumb-preview')
    expect(previews()).toHaveLength(0)

    await userEvent.tab()
    expect(screen.getByAltText('Island')).toHaveFocus()
    expect(previews()).toHaveLength(1)

    await userEvent.tab()
    expect(previews()).toHaveLength(0)
  })
})

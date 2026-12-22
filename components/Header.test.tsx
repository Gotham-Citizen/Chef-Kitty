import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Header from './Header'

describe('Header', () => {
  it('shows the app title and logo', () => {
    render(<Header onHistoryClick={vi.fn()} onSavedClick={vi.fn()} />)

    expect(screen.getByRole('heading', { name: 'Kitty Chef' })).toBeInTheDocument()
    expect(screen.getByAltText('Kitty Chef logo')).toBeInTheDocument()
  })

  it('calls the matching handler for each button', async () => {
    const onHistoryClick = vi.fn()
    const onSavedClick = vi.fn()
    const user = userEvent.setup()
    render(<Header onHistoryClick={onHistoryClick} onSavedClick={onSavedClick} />)

    await user.click(screen.getByRole('button', { name: 'History' }))
    await user.click(screen.getByRole('button', { name: 'Saved' }))

    expect(onHistoryClick).toHaveBeenCalledTimes(1)
    expect(onSavedClick).toHaveBeenCalledTimes(1)
  })
})

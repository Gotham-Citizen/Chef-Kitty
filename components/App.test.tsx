import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../src/App'

describe('App', () => {
  it('renders the header and sets the page title', async () => {
    render(<App />)

    expect(await screen.findByRole('heading', { name: 'Kitty Chef' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(document.title).toBe('Kitty Chef')
  })
})

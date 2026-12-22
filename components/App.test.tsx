import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('App', () => {
  it('renders the header and sets the page title', async () => {
    render(<App />)

    expect(await screen.findByRole('heading', { name: 'Kitty Chef' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(document.title).toBe('Kitty Chef')
  })

  it('keeps one h1 when a recipe starts with a markdown h1', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      if (String(input) === import.meta.env.VITE_API_URL) {
        return Promise.resolve(new Response(
          JSON.stringify({ recipe: '# Tomato Soup\n\nBoil the tomatoes.', dishName: 'Tomato Soup', dishNameEn: 'Tomato Soup' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ))
      }
      return Promise.resolve(new Response('{}', { status: 404 }))
    }))
    const user = userEvent.setup()
    render(<App />)

    const input = screen.getByRole('combobox', { name: 'Add ingredient' })
    for (const name of ['tomato', 'onion', 'garlic', 'salt']) {
      await user.type(input, `${name}{Enter}`)
    }
    await user.click(screen.getByRole('button', { name: 'Get a recipe' }))

    expect(await screen.findByRole('heading', { level: 2, name: 'Tomato Soup' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})

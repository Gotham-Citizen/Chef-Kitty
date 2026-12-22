import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Main from './Main'

const API_URL = 'http://api.test/api/recipe'

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// Answers the recipe API and fails every other request, so the photo lookup stops early.
function stubRecipeApi(recipe: string, dishName: string) {
  const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
    const url = String(input)
    if (url === API_URL) {
      return Promise.resolve(jsonResponse({ recipe, dishName, dishNameEn: dishName }, 200))
    }
    return Promise.resolve(jsonResponse({}, 404))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('Main', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', API_URL)
    Element.prototype.scrollIntoView = vi.fn()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('shows the recipe that the API returns', async () => {
    const recipe = '# Tomato Egg Rice\n\n- 2 eggs\n- 1 tomato'
    const fetchMock = stubRecipeApi(recipe, 'Tomato Egg Rice')
    const user = userEvent.setup()
    render(<Main isRecipesModalOpen={false} onCloseRecipesModal={vi.fn()} isHistory />)

    const input = screen.getByLabelText('Add ingredient')
    for (const ingredient of ['egg', 'tomato', 'onion', 'rice']) {
      await user.type(input, `${ingredient}{Enter}`)
    }

    await user.click(screen.getByRole('button', { name: 'Get a recipe' }))

    expect(await screen.findByRole('heading', { name: 'Tomato Egg Rice' })).toBeInTheDocument()
    expect(screen.getByText('2 eggs')).toBeInTheDocument()
    expect(screen.getByText('1 tomato')).toBeInTheDocument()

    const recipeCall = fetchMock.mock.calls.find(([url]) => String(url) === API_URL)
    expect(recipeCall).toBeDefined()
    const body = JSON.parse(String((recipeCall?.[1] as RequestInit).body)) as {
      ingredients: string[]
      language: string
    }
    expect(body.ingredients).toEqual(['egg', 'tomato', 'onion', 'rice'])
    expect(body.language).toBe('en')
  })

  it('removes duplicate tags from saved recipes already stored in localStorage', () => {
    localStorage.setItem('chef-kitty-saved', JSON.stringify([{
      id: 1,
      recipe: '# Dish',
      ingredients: ['egg'],
      language: 'en',
      dishName: 'Dish',
      dishNameEn: 'Dish',
      photo: null,
      savedAt: '2026-01-01T00:00:00.000Z',
      tags: ['Quick', 'quick', 'spicy', 'SPICY'],
    }]))

    render(<Main isRecipesModalOpen={false} onCloseRecipesModal={vi.fn()} isHistory />)

    const stored = JSON.parse(localStorage.getItem('chef-kitty-saved') || '[]') as {
      tags?: string[]
    }[]
    expect(stored[0].tags).toEqual(['Quick', 'spicy'])
  })

  it('links an invalid-ingredient error to the input', async () => {
    const user = userEvent.setup()
    render(<Main isRecipesModalOpen={false} onCloseRecipesModal={vi.fn()} isHistory />)

    const input = screen.getByLabelText('Add ingredient')
    expect(input).not.toHaveAttribute('aria-invalid')
    expect(input).not.toHaveAttribute('aria-describedby')

    await user.type(input, '123{Enter}')

    const message = screen.getByText('Please enter a valid food ingredient (e.g. oregano, chicken)')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', message.id)

    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(input).not.toHaveAttribute('aria-invalid')
    expect(input).not.toHaveAttribute('aria-describedby')
  })

  it('announces share feedback through a mounted status region', async () => {
    stubRecipeApi('# Tomato Egg Rice\n\n- 2 eggs', 'Tomato Egg Rice')
    const user = userEvent.setup()
    render(<Main isRecipesModalOpen={false} onCloseRecipesModal={vi.fn()} isHistory />)

    const input = screen.getByLabelText('Add ingredient')
    for (const ingredient of ['egg', 'tomato', 'onion', 'rice']) {
      await user.type(input, `${ingredient}{Enter}`)
    }
    await user.click(screen.getByRole('button', { name: 'Get a recipe' }))
    await screen.findByRole('heading', { name: 'Tomato Egg Rice' })

    // Mounted before any text exists, so screen readers watch it from the start.
    const feedback = document.querySelector<HTMLElement>('.recipe-action-feedback')
    expect(feedback).toHaveAttribute('role', 'status')
    expect(feedback).toBeEmptyDOMElement()

    await user.click(screen.getByRole('button', { name: 'Share' }))

    expect(feedback).toHaveTextContent("Copied to clipboard!")
  })
})

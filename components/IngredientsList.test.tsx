import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import IngredientsList from './IngredientsList'

function renderList(overrides: Partial<React.ComponentProps<typeof IngredientsList>> = {}) {
  const props = {
    ingredients: ['egg', 'tomato', 'onion', 'rice'],
    getRecipe: vi.fn(),
    removeIngredient: vi.fn(),
    loading: false,
    hasRecipe: false,
    ...overrides,
  }
  render(<IngredientsList {...props} />)
  return props
}

describe('IngredientsList', () => {
  it('lists the ingredients', () => {
    renderList()

    expect(screen.getByText('egg')).toBeInTheDocument()
    expect(screen.getByText('rice')).toBeInTheDocument()
    expect(screen.getByRole('list')).not.toHaveAttribute('aria-live')
    expect(screen.getByRole('status')).toHaveTextContent('Ingredients on hand: egg, tomato, onion, rice')
  })

  it('asks for more ingredients below four', () => {
    renderList({ ingredients: ['egg', 'tomato'] })

    expect(screen.getByText('Add at least 4 ingredients to generate a recipe.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Get a recipe' })).not.toBeInTheDocument()
  })

  it('passes the ingredients to getRecipe', async () => {
    const props = renderList()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Get a recipe' }))

    expect(props.getRecipe).toHaveBeenCalledWith(['egg', 'tomato', 'onion', 'rice'])
  })

  it('removes an ingredient by index', async () => {
    const props = renderList()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Remove onion' }))

    expect(props.removeIngredient).toHaveBeenCalledWith(2)
  })

  it('shows the loading label and disables the button', () => {
    renderList({ loading: true })

    expect(screen.getByRole('button', { name: 'Loading...' })).toBeDisabled()
  })
})

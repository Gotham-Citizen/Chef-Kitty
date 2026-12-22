import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { useTranslation } from 'react-i18next'
import type { Translate } from '../src/types'
import SavedLimitModal from './SavedLimitModal'

const recipes = [
  { id: 1, ingredients: ['egg', 'tomato'], savedAt: '2026-01-01T00:00:00.000Z' },
  { id: 2, ingredients: ['onion', 'rice'], savedAt: '2026-01-02T00:00:00.000Z' },
]

function Harness(props: { onDelete: (id: number) => void; onCancel: () => void }) {
  const { t } = useTranslation()
  return (
    <SavedLimitModal
      recipes={recipes}
      limit={50}
      onDelete={props.onDelete}
      onCancel={props.onCancel}
      t={t as Translate}
    />
  )
}

describe('SavedLimitModal', () => {
  it('shows the warning and opens the pick list', async () => {
    const user = userEvent.setup()
    render(<Harness onDelete={vi.fn()} onCancel={vi.fn()} />)

    expect(screen.getByRole('heading', { name: 'Recipe limit reached' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete a recipe to save this one' }))

    const heading = screen.getByRole('heading', { name: 'Choose a recipe to delete' })
    expect(heading).toBeInTheDocument()
    expect(heading).toHaveFocus()
    expect(screen.getByText('egg, tomato')).toBeInTheDocument()
  })

  it('deletes the chosen recipe', async () => {
    const onDelete = vi.fn()
    const user = userEvent.setup()
    render(<Harness onDelete={onDelete} onCancel={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: 'Delete a recipe to save this one' }))
    await user.click(screen.getByRole('button', { name: 'Delete onion, rice' }))

    expect(onDelete).toHaveBeenCalledWith(2)
  })

  it('cancels on Escape', async () => {
    const onCancel = vi.fn()
    const user = userEvent.setup()
    render(<Harness onDelete={vi.fn()} onCancel={onCancel} />)

    await user.keyboard('{Escape}')

    expect(onCancel).toHaveBeenCalled()
  })
})

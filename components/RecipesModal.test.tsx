import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { useTranslation } from 'react-i18next'
import type { RecipeEntry, Translate } from '../src/types'
import RecipesModal from './RecipesModal'

const recipes: RecipeEntry[] = [
  {
    id: 1,
    ingredients: ['egg', 'tomato'],
    savedAt: '2026-01-01T00:00:00.000Z',
    recipe: '# Egg and tomato',
    language: 'en',
    dishName: 'Egg and tomato',
    dishNameEn: 'Egg and tomato',
    photo: null,
    tags: ['Quick'],
  },
  {
    id: 2,
    ingredients: ['onion', 'rice'],
    savedAt: '2026-01-02T00:00:00.000Z',
    recipe: '# Onion and rice',
    language: 'en',
    dishName: 'Onion and rice',
    dishNameEn: 'Onion and rice',
    photo: null,
    tags: [],
  },
]

type Recipe = RecipeEntry

type Handlers = {
  recipes?: Recipe[]
  onDelete?: (recipe: Recipe) => void
  onViewRecipe?: (recipe: Recipe) => void
  onUpdateTags?: (id: number, tags: string[]) => void
  onRenameTag?: (oldTag: string, newTag: string) => void
}

function Harness(props: { isHistory: boolean } & Handlers) {
  const { t } = useTranslation()
  return (
    <RecipesModal
      recipes={props.recipes ?? recipes}
      isHistory={props.isHistory}
      savedLimit={50}
      onDelete={props.onDelete ?? vi.fn()}
      onViewRecipe={props.onViewRecipe ?? vi.fn()}
      onUpdateTags={props.onUpdateTags ?? vi.fn()}
      onRenameTag={props.onRenameTag ?? vi.fn()}
      onClose={vi.fn()}
      t={t as Translate}
    />
  )
}

describe('RecipesModal', () => {
  it('renders the history tab', () => {
    render(<Harness isHistory />)

    expect(screen.getByRole('heading', { name: 'History' })).toBeInTheDocument()
    expect(screen.getByText('Most recent 5 searched recipes')).toBeInTheDocument()
    expect(screen.getByText('egg, tomato')).toBeInTheDocument()
    expect(screen.getAllByText(/^Searched on /)).toHaveLength(2)
  })

  it('renders the saved tab with tags', () => {
    render(<Harness isHistory={false} />)

    expect(screen.getByRole('heading', { name: 'Saved Recipes' })).toBeInTheDocument()
    expect(screen.getByText('Save up to 50 recipes')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'All' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Quick' })).toBeInTheDocument()
    expect(screen.getAllByText(/^Saved on /)).toHaveLength(2)
  })

  it('renames a tag on a saved recipe', async () => {
    const onRenameTag = vi.fn()
    const user = userEvent.setup()
    render(<Harness isHistory={false} onRenameTag={onRenameTag} />)

    await user.click(screen.getAllByRole('button', { name: 'Edit tags' })[0])
    const quickButtons = screen.getAllByRole('button', { name: 'Quick' })
    await user.click(quickButtons[quickButtons.length - 1])
    const renameInput = screen.getByDisplayValue('Quick')
    await user.clear(renameInput)
    await user.type(renameInput, 'Dinner{Enter}')

    expect(onRenameTag).toHaveBeenCalledWith('Quick', 'Dinner')
  })

  it('adds a tag to a saved recipe', async () => {
    const onUpdateTags = vi.fn()
    const user = userEvent.setup()
    render(<Harness isHistory={false} onUpdateTags={onUpdateTags} />)

    await user.click(screen.getAllByRole('button', { name: 'Edit tags' })[0])
    await user.type(screen.getByPlaceholderText('Add tag, press Enter'), 'Dinner{Enter}')

    expect(onUpdateTags).toHaveBeenCalledWith(1, ['Quick', 'Dinner'])
  })

  it('shows the duplicate tag prompt and saves under the existing tag', async () => {
    const onUpdateTags = vi.fn()
    const user = userEvent.setup()
    render(<Harness isHistory={false} onUpdateTags={onUpdateTags} />)

    const editButtons = screen.getAllByRole('button', { name: 'Edit tags' })
    await user.click(editButtons[editButtons.length - 1])
    await user.type(screen.getByPlaceholderText('Add tag, press Enter'), 'quick{Enter}')

    expect(screen.getByRole('heading', { name: 'Duplicate tag' })).toBeInTheDocument()
    expect(screen.getByText("Tag 'quick' already exists as 'Quick'. Save under that tag or cancel?")).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: "Save under 'Quick'" }))

    expect(onUpdateTags).toHaveBeenCalledWith(2, ['Quick'])
    expect(screen.queryByRole('heading', { name: 'Duplicate tag' })).not.toBeInTheDocument()
  })

  it('removes a tag from a saved recipe', async () => {
    const onUpdateTags = vi.fn()
    const user = userEvent.setup()
    render(<Harness isHistory={false} onUpdateTags={onUpdateTags} />)

    await user.click(screen.getAllByRole('button', { name: 'Edit tags' })[0])
    await user.click(screen.getByRole('button', { name: 'Remove tag' }))

    expect(onUpdateTags).toHaveBeenCalledWith(1, [])
  })

  it('prompts instead of adding a tag the recipe already has', async () => {
    const onUpdateTags = vi.fn()
    const user = userEvent.setup()
    render(<Harness isHistory={false} onUpdateTags={onUpdateTags} />)

    await user.click(screen.getAllByRole('button', { name: 'Edit tags' })[0])
    await user.type(screen.getByPlaceholderText('Add tag, press Enter'), 'quick{Enter}')

    expect(screen.getByRole('heading', { name: 'Duplicate tag' })).toBeInTheDocument()
    expect(screen.getByText("This recipe is already saved under 'Quick'.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: "Save under 'Quick'" })).not.toBeInTheDocument()
    expect(onUpdateTags).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(screen.queryByRole('heading', { name: 'Duplicate tag' })).not.toBeInTheDocument()
  })

  it('cancels the duplicate tag prompt', async () => {
    const onUpdateTags = vi.fn()
    const user = userEvent.setup()
    render(<Harness isHistory={false} onUpdateTags={onUpdateTags} />)

    const editButtons = screen.getAllByRole('button', { name: 'Edit tags' })
    await user.click(editButtons[editButtons.length - 1])
    await user.type(screen.getByPlaceholderText('Add tag, press Enter'), 'quick{Enter}')

    expect(screen.getByRole('heading', { name: 'Duplicate tag' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('heading', { name: 'Duplicate tag' })).not.toBeInTheDocument()
    expect(onUpdateTags).not.toHaveBeenCalled()
  })

  it('closes the tag input on Escape without closing the modal', async () => {
    const onUpdateTags = vi.fn()
    const user = userEvent.setup()
    render(<Harness isHistory={false} onUpdateTags={onUpdateTags} />)

    await user.click(screen.getAllByRole('button', { name: 'Edit tags' })[0])
    await user.type(screen.getByPlaceholderText('Add tag, press Enter'), 'Dinner{Escape}')

    expect(screen.queryByPlaceholderText('Add tag, press Enter')).not.toBeInTheDocument()
    expect(onUpdateTags).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Saved Recipes' })).toBeInTheDocument()
  })

  it('opens a recipe when its row is clicked', async () => {
    const onViewRecipe = vi.fn()
    const user = userEvent.setup()
    render(<Harness isHistory={false} onViewRecipe={onViewRecipe} />)

    await user.click(screen.getByText('egg, tomato'))

    expect(onViewRecipe).toHaveBeenCalledWith(recipes[0])
  })

  it('deletes a recipe without opening it', async () => {
    const onDelete = vi.fn()
    const onViewRecipe = vi.fn()
    const user = userEvent.setup()
    render(<Harness isHistory={false} onDelete={onDelete} onViewRecipe={onViewRecipe} />)

    await user.click(screen.getByRole('button', { name: 'Delete egg, tomato' }))

    expect(onDelete).toHaveBeenCalledWith(recipes[0])
    expect(onViewRecipe).not.toHaveBeenCalled()
  })

  it('filters recipes by tag chip', async () => {
    const user = userEvent.setup()
    render(<Harness isHistory={false} />)

    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Quick' })).toHaveAttribute('aria-pressed', 'false')

    await user.click(screen.getByRole('button', { name: 'Quick' }))

    expect(screen.getByText('egg, tomato')).toBeInTheDocument()
    expect(screen.queryByText('onion, rice')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Quick' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'false')

    await user.click(screen.getByRole('button', { name: 'All' }))

    expect(screen.getByText('onion, rice')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('gives the focused tag input a visible accent focus ring', async () => {
    const user = userEvent.setup()
    render(<Harness isHistory={false} />)

    await user.click(screen.getAllByRole('button', { name: 'Edit tags' })[0])
    const tagInput = screen.getByPlaceholderText('Add tag, press Enter')

    // jsdom does not match :focus-visible on keyboard focus, so check that
    // the keyboard focus lands on the tag input and that the CSS rule it
    // will match draws a visible ring.
    expect(tagInput).toHaveFocus()
    const css = readFileSync(resolve(process.cwd(), 'styles/index.css'), 'utf8')
    const rule = css.match(/\.tag-input:focus-visible\s*\{([^}]*)\}/)
    expect(rule?.[1]).toMatch(/outline:\s*2px solid var\(--color-action\)/)
    expect(rule?.[1]).not.toMatch(/outline:\s*(none|0)/)
  })

  it('saves a rename under an existing tag', async () => {
    const onRenameTag = vi.fn()
    const onUpdateTags = vi.fn()
    const user = userEvent.setup()
    const taggedRecipes: Recipe[] = [recipes[0], { ...recipes[1], tags: ['Dinner'] }]
    render(
      <Harness isHistory={false} recipes={taggedRecipes} onRenameTag={onRenameTag} onUpdateTags={onUpdateTags} />
    )

    await user.click(screen.getAllByRole('button', { name: 'Edit tags' })[0])
    const quickButtons = screen.getAllByRole('button', { name: 'Quick' })
    await user.click(quickButtons[quickButtons.length - 1])
    const renameInput = screen.getByDisplayValue('Quick')
    await user.clear(renameInput)
    await user.type(renameInput, 'Dinner{Enter}')

    expect(screen.getByRole('heading', { name: 'Duplicate tag' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: "Save under 'Dinner'" }))

    expect(onRenameTag).toHaveBeenCalledWith('Quick', 'Dinner')
    expect(onUpdateTags).not.toHaveBeenCalled()
    expect(screen.queryByRole('heading', { name: 'Duplicate tag' })).not.toBeInTheDocument()
  })
})

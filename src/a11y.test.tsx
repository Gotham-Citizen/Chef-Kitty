import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import App from './App'
import i18n from './utils/i18n'
import type { RecipeEntry } from './types'

// jsdom has no canvas and logs a "not implemented" warning when axe probes it.
beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext
})

afterEach(async () => {
  vi.unstubAllGlobals()
  await i18n.changeLanguage('en')
})

function recipeEntry(overrides: Partial<RecipeEntry> & { id: number }): RecipeEntry {
  return {
    recipe: '## Tomato Soup\n\nBoil the tomatoes.',
    ingredients: ['tomato', 'onion'],
    language: 'en',
    tags: [],
    dishName: 'Tomato Soup',
    dishNameEn: 'Tomato Soup',
    photo: null,
    savedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

function seedSaved(recipes: RecipeEntry[]): void {
  localStorage.setItem('chef-kitty-saved', JSON.stringify(recipes))
}

function seedHistory(recipes: RecipeEntry[]): void {
  localStorage.setItem('chef-kitty-history', JSON.stringify(recipes))
}

function setupApp() {
  const user = userEvent.setup()
  render(<App />)
  return user
}

async function expectAccessible(): Promise<void> {
  const results = await axe.run(document, {
    rules: {
      // jsdom has no layout engine or canvas, so colour contrast cannot be
      // measured here. Contrast is checked by src/theme-contrast.test.ts.
      'color-contrast': { enabled: false },
    },
  })
  const violations = results.violations.map(
    violation =>
      `${violation.id} (${violation.impact}): ${violation.nodes
        .map(node => node.target.join(' '))
        .join(', ')}`,
  )
  expect(violations).toEqual([])
}

// Landmarks and the skip link must stay in the page in every state. A modal
// marks content outside its dialog inert, so query with hidden: true.
function expectLandmarksAndSkipLink(): void {
  expect(screen.getByRole('banner', { hidden: true })).toBeInTheDocument()
  expect(screen.getByRole('navigation', { name: 'Main navigation', hidden: true })).toBeInTheDocument()
  expect(screen.getByRole('main', { hidden: true })).toBeInTheDocument()
  // An aria-hidden skip link has no accessible name, so query it directly.
  const skipLink = document.querySelector<HTMLAnchorElement>('a.skip-link')
  expect(skipLink).not.toBeNull()
  expect(skipLink).toHaveAttribute('href', '#main-content')
  expect(skipLink?.textContent).toBe('Skip to main content')
}

function expectDialogAria(dialog: HTMLElement): void {
  expect(dialog).toHaveAttribute('role', 'dialog')
  expect(dialog).toHaveAttribute('aria-modal', 'true')
  expect(dialog).toHaveAccessibleName()
}

async function openHistory(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'History' }))
  return screen.findByRole('dialog', { name: 'History' })
}

async function openSaved(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Saved' }))
  return screen.findByRole('dialog', { name: 'Saved Recipes' })
}

async function addIngredients(user: ReturnType<typeof userEvent.setup>, names: string[]) {
  const input = screen.getByRole('combobox', { name: 'Add ingredient' })
  for (const name of names) {
    await user.type(input, `${name}{Enter}`)
  }
}

async function openViewerFromHistory(user: ReturnType<typeof userEvent.setup>) {
  await openHistory(user)
  // Exact name: the delete button reads "Delete tomato, onion" too.
  await user.click(screen.getByRole('button', { name: 'tomato, onion' }))
  const viewer = await screen.findByRole('dialog', { name: /Kitty Chef Recommends/i })
  await screen.findByRole('heading', { name: 'Tomato Soup' })
  return viewer
}

describe('accessibility', () => {
  it('has no axe violations on the initial page', async () => {
    setupApp()
    await expectAccessible()
  })

  it('moves focus to main when the skip link is activated', async () => {
    const user = setupApp()

    await user.tab()
    const skipLink = screen.getByRole('link', { name: 'Skip to main content' })
    expect(document.activeElement).toBe(skipLink)

    await user.click(skipLink)

    expect(document.activeElement).toBe(screen.getByRole('main'))
  })

  it('has no axe violations with the suggestions list open', async () => {
    const user = setupApp()

    const input = screen.getByRole('combobox', { name: 'Add ingredient' })
    await user.type(input, 'tom')

    expect(await screen.findByRole('listbox', { name: 'Ingredient suggestions' })).toBeInTheDocument()
    expect(input).toHaveAttribute('aria-expanded', 'true')
    expect(input).toHaveAttribute('aria-controls', 'ingredient-suggestions')

    await expectAccessible()
  })

  it('has no axe violations with the history dialog open', async () => {
    const user = setupApp()

    expect(await openHistory(user)).toBeInTheDocument()

    await expectAccessible()
  })

  it('has no axe violations in the saved recipes view with tags', async () => {
    seedSaved([
      recipeEntry({ id: 1, tags: ['quick', 'spicy'] }),
      recipeEntry({ id: 2, ingredients: ['egg', 'rice'], tags: ['quick'] }),
    ])
    const user = setupApp()

    expect(await openSaved(user)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'quick' })).toBeInTheDocument()

    await expectAccessible()
  })

  it('has no axe violations in tag edit mode', async () => {
    seedSaved([
      recipeEntry({ id: 1, tags: ['quick', 'spicy'] }),
      recipeEntry({ id: 2, ingredients: ['egg', 'rice'], tags: ['quick'] }),
    ])
    const user = setupApp()

    await openSaved(user)
    await user.click(screen.getAllByRole('button', { name: 'Edit tags' })[0])
    // Open the rename input for one tag. This is the state that had no label.
    await user.click(document.querySelector<HTMLButtonElement>('.tag-rename-btn')!)

    expect(await screen.findByRole('textbox', { name: 'Rename tag' })).toHaveValue('quick')

    await expectAccessible()
  })

  it('has no axe violations with the duplicate tag prompt open', async () => {
    seedSaved([
      recipeEntry({ id: 1, tags: ['quick'] }),
      recipeEntry({ id: 2, ingredients: ['egg', 'rice'], tags: ['spicy'] }),
    ])
    const user = setupApp()

    await openSaved(user)
    await user.click(screen.getAllByRole('button', { name: 'Edit tags' })[0])
    await user.type(screen.getByPlaceholderText('Add tag, press Enter'), 'spicy{Enter}')

    const dialog = await screen.findByRole('dialog', { name: 'Duplicate tag' })
    expectDialogAria(dialog)
    expectLandmarksAndSkipLink()

    await expectAccessible()
  })

  it('has no axe violations with the recipe viewer open', async () => {
    seedHistory([recipeEntry({ id: 1 })])
    const user = setupApp()

    expect(await openViewerFromHistory(user)).toBeInTheDocument()

    await expectAccessible()
  })

  it('has no axe violations while a recipe is loading', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    const user = setupApp()

    await addIngredients(user, ['tomato', 'onion', 'garlic', 'salt'])
    await user.click(screen.getByRole('button', { name: 'Get a recipe' }))

    expect(await screen.findByText('Generating recipe...')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Loading...' })).toBeDisabled()
    expectLandmarksAndSkipLink()

    await expectAccessible()
  })

  it('has no axe violations in the error state', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))
    const user = setupApp()

    await addIngredients(user, ['tomato', 'onion', 'garlic', 'salt'])
    await user.click(screen.getByRole('button', { name: 'Get a recipe' }))

    expect(await screen.findByText('offline')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
    expectLandmarksAndSkipLink()

    await expectAccessible()
  })

  it('has no axe violations with the duplicate ingredient prompt open', async () => {
    seedSaved([recipeEntry({ id: 1, ingredients: ['tomato', 'onion', 'garlic', 'salt'] })])
    const user = setupApp()

    await addIngredients(user, ['tomato', 'onion', 'garlic', 'salt'])
    await user.click(screen.getByRole('button', { name: 'Get a recipe' }))

    const dialog = await screen.findByRole('dialog', { name: 'Recipe already exists' })
    expectDialogAria(dialog)
    expectLandmarksAndSkipLink()

    await expectAccessible()
  })

  it.each(['zh', 'es'])('has no axe violations in the %s UI', async language => {
    await i18n.changeLanguage(language)
    const user = setupApp()

    expect(document.documentElement.lang).toBe(language)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('link')).toBeInTheDocument()
    expect(screen.getByRole('combobox')).toHaveAccessibleName()

    const nav = screen.getByRole('navigation')
    await user.click(within(nav).getAllByRole('button')[0])
    expect(await screen.findByRole('dialog')).toHaveAccessibleName()

    await expectAccessible()
  })

  it('has no axe violations with the saved-limit dialog open', async () => {
    seedSaved(
      Array.from({ length: 50 }, (_, index) =>
        recipeEntry({
          id: index + 1,
          recipe: `## Saved Dish ${index + 1}`,
          ingredients: [`ingredient-${index + 1}`, 'rice'],
        }),
      ),
    )
    seedHistory([recipeEntry({ id: 99, dishName: 'Fresh Dish', dishNameEn: 'Fresh Dish' })])
    const user = setupApp()

    await openViewerFromHistory(user)
    await user.click(screen.getByRole('button', { name: 'Save Recipe' }))

    expect(await screen.findByRole('dialog', { name: 'Recipe limit reached' })).toBeInTheDocument()
    await expectAccessible()

    // Step two: the recipe pick list.
    await user.click(screen.getByRole('button', { name: 'Delete a recipe to save this one' }))
    expect(await screen.findByRole('heading', { name: 'Choose a recipe to delete' })).toBeInTheDocument()
    expect(await screen.findByRole('dialog', { name: 'Choose a recipe to delete' })).toBeInTheDocument()

    await expectAccessible()
  })
})

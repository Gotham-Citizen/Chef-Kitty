import { describe, expect, it } from 'vitest'
import {
  cleanupSavedRecipeTags,
  dedupeTags,
  SAVED_RECIPES_STORAGE_KEY,
} from './savedRecipeTags'

function storedRecipe(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    recipe: '# Dish',
    ingredients: ['egg'],
    language: 'en',
    dishName: 'Dish',
    dishNameEn: 'Dish',
    photo: null,
    savedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('saved recipe tag cleanup', () => {
  it('removes duplicate tags case-insensitively and keeps the first one', () => {
    expect(dedupeTags(['Quick', 'quick', 'spicy', 'SPICY', 'Quick'])).toEqual(['Quick', 'spicy'])
  })

  it('cleans duplicate tags in localStorage and leaves history and recipes without tags alone', () => {
    const saved = [
      storedRecipe({ id: 1, tags: ['Quick', 'quick', 'spicy', 'SPICY'] }),
      storedRecipe({ id: 2 }),
    ]
    const history = [storedRecipe({ id: 3, tags: ['Quick', 'quick'] })]
    localStorage.setItem(SAVED_RECIPES_STORAGE_KEY, JSON.stringify(saved))
    localStorage.setItem('chef-kitty-history', JSON.stringify(history))

    expect(cleanupSavedRecipeTags()).toBe(true)

    const cleaned = JSON.parse(localStorage.getItem(SAVED_RECIPES_STORAGE_KEY) || '[]') as {
      id: number
      tags?: string[]
    }[]
    expect(cleaned[0].tags).toEqual(['Quick', 'spicy'])
    expect(cleaned[1].tags).toBeUndefined()
    expect(JSON.parse(localStorage.getItem('chef-kitty-history') || '[]')).toEqual(history)
    expect(cleanupSavedRecipeTags()).toBe(false)
  })

  it('returns false when there is no saved data or it cannot be read', () => {
    expect(cleanupSavedRecipeTags()).toBe(false)

    localStorage.setItem(SAVED_RECIPES_STORAGE_KEY, '{not json')
    expect(cleanupSavedRecipeTags()).toBe(false)
    expect(localStorage.getItem(SAVED_RECIPES_STORAGE_KEY)).toBe('{not json')
  })
})

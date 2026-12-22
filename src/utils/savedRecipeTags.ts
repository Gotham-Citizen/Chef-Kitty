import type { RecipeEntry } from '../types'

export const SAVED_RECIPES_STORAGE_KEY = 'chef-kitty-saved'

// Keeps the first spelling and order, and drops later tags with the same
// trimmed, lower-case value.
export function dedupeTags(tags: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const tag of tags) {
    const key = tag.trim().toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(tag)
  }
  return result
}

// One-time migration for saved recipes written before the UI blocked duplicate
// tags. Writes back only when something changed; safe to call again.
export function cleanupSavedRecipeTags(): boolean {
  try {
    const stored = localStorage.getItem(SAVED_RECIPES_STORAGE_KEY)
    if (stored === null) return false
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return false
    let changed = false
    const cleaned = parsed.map(item => {
      if (item === null || typeof item !== 'object') return item
      const recipe = item as RecipeEntry
      if (!Array.isArray(recipe.tags)) return item
      const tags = dedupeTags(recipe.tags)
      if (tags.length === recipe.tags.length) return item
      changed = true
      return { ...recipe, tags }
    })
    if (!changed) return false
    localStorage.setItem(SAVED_RECIPES_STORAGE_KEY, JSON.stringify(cleaned))
    return true
  } catch {
    return false
  }
}

// Shared by the recipe lists in RecipesModal and SavedLimitModal.
export function formatIngredientsPreview(ingredients: string[]): string {
  return `${ingredients.slice(0, 4).join(", ")}${ingredients.length > 4 ? "..." : ""}`
}

export function formatRecipeDate(savedAt: string): string {
  return new Date(savedAt).toLocaleDateString()
}

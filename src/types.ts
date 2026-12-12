import type { TFunction } from "i18next"

export type RecipeLanguage = "en" | "zh" | "es"

export interface RecipeRequest {
  ingredients: string[]
  language: RecipeLanguage
  existingDishes?: string[]
}

export interface RecipeApiResponse {
  recipe: string
  dishName: string
  dishNameEn: string
}

export interface RecipeMeta {
  ingredients: string[]
  language: RecipeLanguage
  dishName: string
  dishNameEn: string
}

export interface RecipeCard {
  id: number
  ingredients: string[]
  savedAt: string
  tags?: string[]
}

export interface RecipeEntry extends RecipeCard {
  recipe: string
  language: RecipeLanguage
  dishName: string
  dishNameEn: string
  photo: string | null
}

export interface ViewingRecipe {
  recipe: string
  ingredients: string[]
  language: RecipeLanguage
  dishName: string
  dishNameEn: string
  photo: string | null
  fromSaved?: boolean
}

export type PendingSave = Omit<ViewingRecipe, "fromSaved">

export interface DuplicateIngredientPrompt extends RecipeEntry {
  source: "saved" | "history"
}

export interface DuplicateRecipePrompt {
  recipeMarkdown: string
  ingredients: string[]
  language: RecipeLanguage
  dishName: string
  dishNameEn: string
}

export type Translate = TFunction

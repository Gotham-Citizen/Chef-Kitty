import type { RecipeApiResponse, RecipeLanguage, RecipeRequest } from "./types"

interface RequestErrorCause {
  status: number | null
  isRateLimited: boolean
}

function getApiUrl(): string {
  const apiUrl = import.meta.env.VITE_API_URL
  if (!apiUrl) throw new Error("VITE_API_URL is not configured")
  return apiUrl
}

export function isRateLimitedError(err: unknown): boolean {
  if (!(err instanceof Error) || typeof err.cause !== "object" || err.cause === null) return false
  return (err.cause as Partial<RequestErrorCause>).isRateLimited === true
}

export async function getRecipeFromGroq(
  ingredientsArr: string[],
  language: RecipeLanguage = "en",
  existingDishes?: string[],
): Promise<RecipeApiResponse> {
  const body: RecipeRequest = { ingredients: ingredientsArr, language }
  if (existingDishes && existingDishes.length > 0) body.existingDishes = existingDishes

  const response = await fetch(getApiUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

  if (response.ok) {
    return (await response.json()) as RecipeApiResponse
  }

  const isRateLimited = response.status === 429
  throw new Error(`Recipe API responded with status ${response.status}`, {
    cause: { status: response.status, isRateLimited } satisfies RequestErrorCause,
  })
}

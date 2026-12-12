import type { RecipeApiResponse, RecipeLanguage, RecipeRequest } from "./types"

const WORKER_URL = import.meta.env.VITE_WORKER_URL

const RETRY_STATUSES = new Set([429, 502, 503])
const RETRY_DELAYS = [800, 1600, 3200]
const MAX_ATTEMPTS = RETRY_DELAYS.length + 1

interface RequestErrorCause {
  status: number | null
  isRateLimited: boolean
}

interface WorkerErrorPayload {
  status?: number
}

function wait(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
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

  let lastStatus: number | null = null
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const response = await fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })

    if (response.ok) {
      return (await response.json()) as RecipeApiResponse
    }

    lastStatus = response.status
    let groqStatus: number | null = null
    try {
      const data = (await response.json()) as WorkerErrorPayload
      groqStatus = data.status ?? null
    } catch { /* body not JSON */ }

    const isRateLimited = response.status === 429 || groqStatus === 429
    const isRetryable = RETRY_STATUSES.has(response.status) || isRateLimited
    if (!isRetryable || attempt === MAX_ATTEMPTS - 1) {
      throw new Error(`Worker responded with status ${response.status}`, {
        cause: { status: response.status, isRateLimited } satisfies RequestErrorCause,
      })
    }

    const retryAfter = Number(response.headers.get("Retry-After"))
    const delay = Number.isFinite(retryAfter) && retryAfter > 0
      ? Math.min(retryAfter * 1000, 5000)
      : RETRY_DELAYS[attempt]
    await wait(delay)
  }
  throw new Error(`Worker responded with status ${lastStatus}`, {
    cause: { status: lastStatus, isRateLimited: true } satisfies RequestErrorCause,
  })
}

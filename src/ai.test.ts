import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getRecipeFromGroq, isRateLimitedError } from './ai'

const API_URL = 'http://api.test/api/recipe'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('getRecipeFromGroq', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', API_URL)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('posts the ingredients and returns the recipe', async () => {
    const payload = { recipe: '## Dish', dishName: 'Dish', dishNameEn: 'Dish' }
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(payload))
    vi.stubGlobal('fetch', fetchMock)

    const result = await getRecipeFromGroq(['egg', 'tomato'], 'en')

    expect(result).toEqual(payload)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(API_URL)
    expect(JSON.parse(String(init.body))).toEqual({ ingredients: ['egg', 'tomato'], language: 'en' })
  })

  it('sends existing dishes only when there are some', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ recipe: '', dishName: '', dishNameEn: '' }))
    vi.stubGlobal('fetch', fetchMock)

    await getRecipeFromGroq(['egg'], 'en', ['Soup'])

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(String(init.body))).toMatchObject({ existingDishes: ['Soup'] })
  })

  it('throws a rate-limit error when the API answers 429', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'busy' }, 429)))

    const error = await getRecipeFromGroq(['egg']).catch((err: unknown) => err)

    expect(error).toBeInstanceOf(Error)
    expect(isRateLimitedError(error)).toBe(true)
  })

  it('throws a non rate-limit error for other failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'boom' }, 500)))

    const error = await getRecipeFromGroq(['egg']).catch((err: unknown) => err)

    expect(error).toBeInstanceOf(Error)
    expect(isRateLimitedError(error)).toBe(false)
  })

  it('detects rate limits from the HTTP 429 status only, not the response body', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ status: 429 }, 502)))

    const error = await getRecipeFromGroq(['egg']).catch((err: unknown) => err)

    expect(isRateLimitedError(error)).toBe(false)
  })

  it('throws when VITE_API_URL is not set', async () => {
    vi.stubEnv('VITE_API_URL', '')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(getRecipeFromGroq(['egg'])).rejects.toThrow('VITE_API_URL is not configured')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('isRateLimitedError', () => {
  it('returns false for values that are not errors', () => {
    expect(isRateLimitedError(null)).toBe(false)
    expect(isRateLimitedError('429')).toBe(false)
    expect(isRateLimitedError(new Error('plain'))).toBe(false)
  })
})

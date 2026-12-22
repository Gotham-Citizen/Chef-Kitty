import { SYSTEM_PROMPT_TEMPLATES, EXISTING_DISH_TEMPLATES, USER_MESSAGE_TEMPLATES } from './prompts'
import type { RecipeApiResponse, RecipeLanguage } from '../src/types'

interface RateLimiterStub {
    fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>
}

export interface RateLimiterNamespace {
    idFromName(name: string): unknown
    get(id: unknown): RateLimiterStub
}

interface Env {
    GROQ_API_KEY: string
    RATE_LIMITER: RateLimiterNamespace
}

interface GroqMessage {
    role: 'system' | 'user'
    content: string
}

interface GroqPayload {
    model: string
    messages: GroqMessage[]
    max_tokens: number
    response_format: {
        type: 'json_schema'
        json_schema: {
            name: string
            strict: boolean
            schema: Record<string, unknown>
        }
    }
}

interface GroqCompletion {
    choices?: {
        message?: {
            content?: string
        }
    }[]
}

interface RecipeRequestBody {
    ingredients?: unknown
    language?: unknown
    existingDishes?: unknown
}

const LANGUAGES: RecipeLanguage[] = ['en', 'zh', 'es']

function normalizeLanguage(value: unknown): RecipeLanguage {
    return LANGUAGES.includes(value as RecipeLanguage) ? (value as RecipeLanguage) : 'en'
}

function normalizeExistingDishes(value: unknown): string[] {
    if (!Array.isArray(value)) return []
    return value.filter((dish): dish is string => typeof dish === 'string')
}

function extractTitle(markdown: string): string {
    const match = String(markdown || '').match(/^\s*#{1,6}\s+(.+)$/m)
    return match ? match[1].trim() : ''
}

function buildUserMessage(ingredients: string[], language: RecipeLanguage): string {
    const template = USER_MESSAGE_TEMPLATES[language] || USER_MESSAGE_TEMPLATES.en
    return template(ingredients)
}

function buildSystemPrompt(language: RecipeLanguage, existingDishes: string[]): string {
    const promptTemplate = SYSTEM_PROMPT_TEMPLATES[language] || SYSTEM_PROMPT_TEMPLATES.en
    let prompt = promptTemplate()
    if (existingDishes && existingDishes.length > 0) {
        const existingTemplate = EXISTING_DISH_TEMPLATES[language] || EXISTING_DISH_TEMPLATES.en
        prompt += existingTemplate(existingDishes)
    }
    return prompt
}

const ALLOWED_ORIGINS = [
    'http://localhost:5173',
    'https://chef-kitty.pages.dev',
]

function getCorsHeaders(request: Request): Record<string, string> {
    const origin = request.headers.get('Origin')
    const headers: Record<string, string> = {
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
    }
    if (origin && ALLOWED_ORIGINS.includes(origin)) {
        headers['Access-Control-Allow-Origin'] = origin
    }
    return headers
}

// Request limits: stop an abusive caller from sending huge prompts to Groq.
const MAX_INGREDIENTS = 50
const MAX_INGREDIENT_LENGTH = 100
const MAX_BODY_BYTES = 16_384

function jsonError(corsHeaders: Record<string, string>, status: number, error: string): Response {
    return new Response(JSON.stringify({ error }), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
}

const RATE_LIMIT_MAX = 10
const RATE_LIMIT_WINDOW_MS = 60_000

interface RateLimitState {
    storage: {
        get<T>(key: string): Promise<T | undefined>
        put<T>(key: string, value: T): Promise<void>
    }
}

interface RateBucket {
    count: number
    resetAt: number
}

interface RateLimitResult {
    allowed: boolean
    retryAfterSeconds: number
}

// One Durable Object per IP. Cloudflare sends every request for the same IP to
// the same object, so all Worker instances share one counter, and the count is
// saved in Durable Object storage so it survives restarts.
export class RateLimiter {
    constructor(private readonly state: RateLimitState) {}

    async fetch(): Promise<Response> {
        const now = Date.now()
        const saved = await this.state.storage.get<RateBucket>('bucket')
        const bucket = saved && saved.resetAt > now
            ? saved
            : { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS }
        bucket.count++
        await this.state.storage.put('bucket', bucket)
        const result: RateLimitResult = {
            allowed: bucket.count <= RATE_LIMIT_MAX,
            retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
        }
        return new Response(JSON.stringify(result), {
            headers: { 'Content-Type': 'application/json' },
        })
    }
}

const MAX_GROQ_RETRIES = 2
const RETRYABLE_STATUSES = new Set([429, 502, 503])

function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
}

function retryDelayMs(groqResponse: Response): number {
    const retryAfter = Number(groqResponse.headers.get('Retry-After'))
    if (Number.isFinite(retryAfter) && retryAfter > 0) {
        return Math.min(retryAfter * 1000, 2000)
    }
    return 500
}

async function callGroq(env: Env, payload: GroqPayload): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
        const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${env.GROQ_API_KEY}`,
            },
            body: JSON.stringify(payload),
        })
        if (groqResponse.ok) return groqResponse
        if (!RETRYABLE_STATUSES.has(groqResponse.status)) return groqResponse
        if (attempt >= MAX_GROQ_RETRIES) return groqResponse
        await sleep(retryDelayMs(groqResponse))
    }
}

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const corsHeaders = getCorsHeaders(request)
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: corsHeaders })
        }

        if (request.method !== 'POST') {
            return jsonError(corsHeaders, 405, 'Method not allowed')
        }

        const contentLength = Number(request.headers.get('Content-Length'))
        if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
            return jsonError(corsHeaders, 413, 'Request body too large')
        }

        try {
            const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
            const limiter = env.RATE_LIMITER.get(env.RATE_LIMITER.idFromName(ip))
            const limit = (await (await limiter.fetch('https://rate-limit/check')).json()) as RateLimitResult
            if (!limit.allowed) {
                return new Response(JSON.stringify({ error: 'Too many requests' }), {
                    status: 429,
                    headers: {
                        ...corsHeaders,
                        'Content-Type': 'application/json',
                        'Retry-After': String(limit.retryAfterSeconds),
                    },
                })
            }

            const rawBody = await request.text()
            if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
                return jsonError(corsHeaders, 413, 'Request body too large')
            }
            let body: RecipeRequestBody
            try {
                const parsed: unknown = JSON.parse(rawBody)
                if (typeof parsed !== 'object' || parsed === null) {
                    return jsonError(corsHeaders, 400, 'Invalid JSON')
                }
                body = parsed as RecipeRequestBody
            } catch {
                return jsonError(corsHeaders, 400, 'Invalid JSON')
            }
            const ingredients = body.ingredients

            if (!Array.isArray(ingredients) || ingredients.length === 0) {
                return jsonError(corsHeaders, 400, 'No ingredients provided')
            }
            if (ingredients.length > MAX_INGREDIENTS) {
                return jsonError(corsHeaders, 400, `Too many ingredients (max ${MAX_INGREDIENTS})`)
            }

            const ingredientList: string[] = []
            for (const item of ingredients) {
                if (typeof item !== 'string') return jsonError(corsHeaders, 400, 'Invalid ingredient')
                const trimmed = item.trim()
                if (!trimmed || trimmed.length > MAX_INGREDIENT_LENGTH) {
                    return jsonError(corsHeaders, 400, 'Invalid ingredient')
                }
                ingredientList.push(trimmed)
            }
            const language = normalizeLanguage(body.language)
            const existingDishes = normalizeExistingDishes(body.existingDishes)

            const groqResponse = await callGroq(env, {
                model: 'openai/gpt-oss-20b',
                messages: [
                    { role: 'system', content: buildSystemPrompt(language, existingDishes) },
                    { role: 'user', content: buildUserMessage(ingredientList, language) },
                ],
                max_tokens: 4096,
                response_format: {
                    type: "json_schema",
                    json_schema: {
                        name: "recipe_response",
                        strict: true,
                        schema: {
                            type: "object",
                            properties: {
                                recipe: { type: "string", description: "The complete recipe as a single markdown string" },
                                dishName: { type: "string", description: "A short, clean name of the dish in the user's language" },
                                dishNameEn: { type: "string", description: "A short, clean English name of the same dish" },
                            },
                            required: ["recipe", "dishName", "dishNameEn"],
                            additionalProperties: false,
                        },
                    },
                },
            })

            if (!groqResponse.ok) {
                const errorText = await groqResponse.text()
                console.error('Groq API error:', groqResponse.status, errorText)
                const responseStatus = groqResponse.status >= 500 || groqResponse.status === 429
                    ? groqResponse.status
                    : 502
                return jsonError(corsHeaders, responseStatus, 'Groq API request failed')
            }

            const completion = (await groqResponse.json()) as GroqCompletion
            const content = completion.choices?.[0]?.message?.content
            if (!content) throw new Error('Groq returned no content')
            const parsed = JSON.parse(content) as RecipeApiResponse
            const recipe = parsed.recipe
            const dishName = (parsed.dishName || '').trim() || extractTitle(recipe)
            const dishNameEn = (parsed.dishNameEn || '').trim() || dishName

            return new Response(JSON.stringify({ recipe, dishName, dishNameEn }), {
                status: 200,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        } catch (err) {
            console.error(err)
            return jsonError(corsHeaders, 500, 'Failed to generate recipe')
        }
    },
}

import { SYSTEM_PROMPT_TEMPLATES, EXISTING_DISH_TEMPLATES, USER_MESSAGE_TEMPLATES } from './prompts'
import type { RecipeApiResponse, RecipeLanguage } from '../src/types'

interface Env {
    GROQ_API_KEY: string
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
    'http://127.0.0.1:5200',
    'https://gotham-citizen.github.io',
]

function getCorsHeaders(request: Request): Record<string, string> {
    const origin = request.headers.get('Origin')
    const isAllowed = ALLOWED_ORIGINS.includes(origin ?? '')
    return {
        'Access-Control-Allow-Origin': isAllowed ? (origin ?? '') : '',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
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
            return new Response(JSON.stringify({ error: 'Method not allowed' }), {
                status: 405,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        try {
            const rawBody = await request.clone().text()
            console.log('Raw body received:', rawBody)

            const body = (await request.json()) as RecipeRequestBody
            const ingredients = body.ingredients
            console.log('Parsed ingredients:', JSON.stringify(ingredients))

            if (!Array.isArray(ingredients) || ingredients.length === 0) {
                return new Response(JSON.stringify({ error: 'No ingredients provided' }), {
                    status: 400,
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                })
            }

            const ingredientList = ingredients.map(item => String(item))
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
                return new Response(JSON.stringify({ error: 'Groq API request failed', status: groqResponse.status }), {
                    status: responseStatus,
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                })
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
            return new Response(JSON.stringify({ error: 'Failed to generate recipe' }), {
                status: 500,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }
    },
}

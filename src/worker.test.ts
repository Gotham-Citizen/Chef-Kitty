import { afterEach, describe, expect, it, vi } from 'vitest'
import worker, { RateLimiter } from '../worker/worker'
import type { RateLimiterNamespace } from '../worker/worker'

function makeEnv() {
    const objects = new Map<string, RateLimiter>()
    const namespace: RateLimiterNamespace = {
        idFromName: name => name,
        get: id => {
            const key = String(id)
            let object = objects.get(key)
            if (!object) {
                const store = new Map<string, unknown>()
                object = new RateLimiter({
                    storage: {
                        get: async <T>(name: string) => store.get(name) as T | undefined,
                        put: async <T>(name: string, value: T) => { store.set(name, value) },
                    },
                })
                objects.set(key, object)
            }
            const target = object
            return { fetch: () => target.fetch() }
        },
    }
    return { GROQ_API_KEY: 'test-key', RATE_LIMITER: namespace }
}

function post(body: unknown, ip = '198.51.100.20'): Request {
    return new Request('https://worker.test/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
        body: JSON.stringify(body),
    })
}

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

describe('worker CORS headers', () => {
    it('echoes the origin when it is allowed', async () => {
        const request = new Request('https://worker.test/', {
            method: 'OPTIONS',
            headers: { Origin: 'http://localhost:5173' },
        })
        const response = await worker.fetch(request, makeEnv())
        expect(response.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173')
    })

    it('omits the allow-origin header when the origin is not allowed', async () => {
        const request = new Request('https://worker.test/', {
            method: 'OPTIONS',
            headers: { Origin: 'https://evil.example' },
        })
        const response = await worker.fetch(request, makeEnv())
        expect(response.headers.has('Access-Control-Allow-Origin')).toBe(false)
    })
})

describe('worker rate limit', () => {
    it('answers 429 after 10 requests in a minute from one caller', async () => {
        const env = makeEnv()
        for (let i = 0; i < 10; i++) {
            expect((await worker.fetch(post({ ingredients: [] }), env)).status).toBe(400)
        }
        const blocked = await worker.fetch(post({ ingredients: [] }), env)
        expect(blocked.status).toBe(429)
        expect(blocked.headers.get('Retry-After')).toBeTruthy()

        // A different IP has its own counter.
        expect((await worker.fetch(post({ ingredients: [] }, '198.51.100.21'), env)).status).toBe(400)
    })
})

describe('worker request limits', () => {
    it('rejects too many ingredients', async () => {
        const ingredients = Array.from({ length: 51 }, (_, i) => `item ${i}`)
        const response = await worker.fetch(post({ ingredients }), makeEnv())
        expect(response.status).toBe(400)
    })

    it('rejects an ingredient that is too long', async () => {
        const response = await worker.fetch(post({ ingredients: ['x'.repeat(101)] }), makeEnv())
        expect(response.status).toBe(400)
    })

    it('returns 400 for invalid JSON', async () => {
        const request = new Request('https://worker.test/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.22' },
            body: '{not json',
        })
        const response = await worker.fetch(request, makeEnv())
        expect(response.status).toBe(400)
        expect(await response.json()).toEqual({ error: 'Invalid JSON' })
    })

    it('rejects a body over 16 KB', async () => {
        const response = await worker.fetch(post({ ingredients: ['salt'], padding: 'x'.repeat(20_000) }), makeEnv())
        expect(response.status).toBe(413)
    })

    it('omits the upstream status from the Groq error response', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('upstream failed', { status: 400 }))))

        const response = await worker.fetch(post({ ingredients: ['salt'] }), makeEnv())
        const body = (await response.json()) as Record<string, unknown>

        expect(response.status).toBe(502)
        expect(body).toEqual({ error: 'Groq API request failed' })
    })
})

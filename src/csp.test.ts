import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// The meta CSP in index.html sets the directives a meta tag can set.
// public/_headers adds frame-ancestors and the other security headers.
// Vitest runs with the project root as cwd.
const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')

function parsePolicy(policy: string): Map<string, string[]> {
  const directives = new Map<string, string[]>()
  for (const part of policy.split(';')) {
    const tokens = part.trim().split(/\s+/).filter(Boolean)
    if (tokens.length === 0) continue
    directives.set(tokens[0].toLowerCase(), tokens.slice(1).sort())
  }
  return directives
}

function metaPolicy(): Map<string, string[]> {
  const match = html.match(
    /<meta\s+http-equiv="Content-Security-Policy"\s+content="([\s\S]*?)"\s*\/?>/i,
  )
  if (!match) throw new Error('index.html has no Content-Security-Policy meta tag')
  return parsePolicy(match[1])
}

const meta = metaPolicy()

describe('Content-Security-Policy meta tag', () => {
  it('keeps scripts strict and plugins blocked', () => {
    expect(meta.get('default-src')).toEqual(["'self'"])
    expect(meta.get('script-src')).toEqual(["'self'"])
    expect(meta.get('object-src')).toEqual(["'none'"])
    expect(meta.get('base-uri')).toEqual(["'self'"])
    expect(meta.get('form-action')).toEqual(["'self'"])
  })

  it('loads styles and fonts only from the app itself', () => {
    expect(meta.get('style-src')).toEqual(["'self'"])
    expect(meta.get('font-src')).toEqual(["'self'"])
  })

  it('allows images only from the app and the dish photo hosts', () => {
    expect(meta.get('img-src')).toEqual(
      [
        "'self'",
        'blob:',
        'data:',
        'https://commons.wikimedia.org',
        'https://upload.wikimedia.org',
        'https://www.themealdb.com',
      ].sort(),
    )
  })

  it('allows connect only to the app, the API origin and the photo lookup hosts', () => {
    // vite.config.ts adds the VITE_API_URL origin and, in dev, ws:/wss: for HMR.
    expect(meta.get('connect-src')).toEqual(
      [
        "'self'",
        'https://commons.wikimedia.org',
        'https://www.themealdb.com',
      ].sort(),
    )
    expect(meta.get('connect-src')).not.toContain('https:')
  })
})

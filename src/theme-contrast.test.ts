import { readFileSync } from 'node:fs'
import { resolve as resolvePath } from 'node:path'
import { describe, expect, it } from 'vitest'

// Reads the real token values from the stylesheet, so the test cannot drift
// from the theme. No DOM, no layout, no canvas — only the hex values.
// Vitest runs with the project root as cwd. import.meta.url is not a file URL
// inside the jsdom environment, so resolve the path from cwd instead.
const css = readFileSync(resolvePath(process.cwd(), 'styles/index.css'), 'utf8')

function parseRootTokens(source: string): Map<string, string> {
  const start = source.indexOf(':root {')
  const end = source.indexOf('}', start)
  if (start === -1 || end === -1) throw new Error('styles/index.css has no :root block')

  const tokens = new Map<string, string>()
  for (const match of source.slice(start, end).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    tokens.set(match[1], match[2].trim())
  }
  return tokens
}

const lightTokens = parseRootTokens(css)

function resolveToken(tokens: Map<string, string>, name: string, depth = 0): string {
  const value = tokens.get(name)
  if (!value) throw new Error(`Token ${name} is not defined in styles/index.css`)
  if (depth > 5) throw new Error(`Token ${name} has a circular var() reference`)
  const alias = value.match(/^var\((--[\w-]+)\)$/)
  return alias ? resolveToken(tokens, alias[1], depth + 1) : value
}

function channel(byte: number): number {
  const c = byte / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const digits = hex.trim().replace(/^#/, '')
  if (!/^[0-9a-f]{6}$/i.test(digits)) throw new Error(`Not a 6-digit hex colour: ${hex}`)
  const [r, g, b] = [0, 2, 4].map(i => parseInt(digits.slice(i, i + 2), 16))
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(fg: string, bg: string): number {
  const a = luminance(fg)
  const b = luminance(bg)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

function failingPairs(tokens: Map<string, string>, pairs: Array<[string, string]>, minimum: number): string[] {
  return pairs
    .map(([fg, bg]) => ({ fg, bg, ratio: contrast(resolveToken(tokens, fg), resolveToken(tokens, bg)) }))
    .filter(({ ratio }) => ratio < minimum)
    .map(({ fg, bg, ratio }) => `${fg} on ${bg} = ${ratio.toFixed(2)}:1 (needs ${minimum}:1)`)
}

// Text pairs that the stylesheet actually renders (WCAG 1.4.3, 4.5:1).
const textPairs: Array<[string, string]> = [
  ['--color-text', '--color-bg'],
  ['--color-text', '--color-surface'],
  ['--color-text', '--color-surface-subtle'],
  ['--color-text-muted', '--color-bg'],
  ['--color-text-muted', '--color-surface'],
  ['--color-text-muted', '--color-surface-subtle'],
  ['--color-text-muted', '--color-surface-hover'],
  ['--color-text-soft', '--color-bg'],
  ['--color-text-soft', '--color-surface'],
  ['--color-text-soft', '--color-surface-subtle'],
  ['--color-text-subtle', '--color-bg'],
  ['--color-text-subtle', '--color-surface'],
  ['--color-text-error', '--color-bg'],
  ['--color-text-error', '--color-surface'],
  ['--color-text-error', '--color-surface-error'],
  ['--color-text-success', '--color-bg'],
  ['--color-text-success', '--color-surface'],
  ['--color-text-success', '--color-surface-subtle'],
  ['--color-text-inverse', '--color-surface-inverse'],
  ['--color-action-text', '--color-action'],
  ['--color-action-text', '--color-action-hover'],
  ['--color-action', '--color-bg'],
  ['--color-action', '--color-surface'],
  ['--color-action', '--color-surface-subtle'],
  ['--color-action', '--color-surface-hover'],
]

// Icon and control colours (WCAG 1.4.11, 3:1) and the focus ring.
const iconPairs: Array<[string, string]> = [
  ['--color-text-soft', '--color-bg'],
  ['--color-text-soft', '--color-surface'],
  ['--color-text-subtle', '--color-bg'],
  ['--color-text-subtle', '--color-surface'],
  ['--color-text-error', '--color-surface'],
  ['--color-text-error', '--color-surface-error'],
  ['--color-focus', '--color-bg'],
  ['--color-focus', '--color-surface'],
  ['--color-action', '--color-surface'],
]

// Input, tag-chip, secondary-button and suggestions-dropdown borders
// (WCAG 1.4.11, 3:1). Secondary buttons sit on the header (surface) and the
// page (bg); the dropdown sits on the page (bg) with a surface fill.
const borderPairs: Array<[string, string]> = [
  ['--color-border-control', '--color-surface'],
  ['--color-border-control', '--color-bg'],
]

describe('theme colour contrast (light)', () => {
  it('defines the tokens the test reads', () => {
    expect(lightTokens.size).toBeGreaterThan(50)
    expect(resolveToken(lightTokens, '--color-text')).toMatch(/^#[0-9a-f]{6}$/i)
    expect(resolveToken(lightTokens, '--color-action-text')).toBe(resolveToken(lightTokens, '--color-text-inverse'))
  })

  it('keeps every text pair at 4.5:1 or better', () => {
    expect(textPairs.length).toBeGreaterThan(15)
    expect(failingPairs(lightTokens, textPairs, 4.5)).toEqual([])
  })

  it('keeps every icon and control pair at 3:1 or better', () => {
    expect(iconPairs.length).toBeGreaterThan(5)
    expect(failingPairs(lightTokens, iconPairs, 3)).toEqual([])
  })

  it('keeps input, chip, button and dropdown borders at 3:1 or better', () => {
    expect(failingPairs(lightTokens, borderPairs, 3)).toEqual([])
  })
})

describe('theme colour contrast (single light palette)', () => {
  it('keeps the light colours when the system is in dark mode', () => {
    expect(css).not.toMatch(/prefers-color-scheme:\s*dark/)
    expect(css).toMatch(/color-scheme:\s*light;/)
  })
})

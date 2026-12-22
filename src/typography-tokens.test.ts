import { readFileSync } from 'node:fs'
import { resolve as resolvePath } from 'node:path'
import { describe, expect, it } from 'vitest'

// Component rules must use typography role tokens (--type-*), never a direct
// size step (--text-*) or a raw font size. The :root block holds the scale and
// role definitions, so it is removed before the checks run.
const rawCss = readFileSync(resolvePath(process.cwd(), 'styles/index.css'), 'utf8')
const css = rawCss.replace(/\/\*[\s\S]*?\*\//g, '')
const rootBlocks = [...css.matchAll(/:root\s*\{([^}]*)\}/g)].map(match => match[1])
const componentCss = css.replace(/:root\s*\{[^}]*\}/g, '')
const definedRoleTokens = new Set(
  rootBlocks.flatMap(block =>
    [...block.matchAll(/(--type-[a-z0-9-]+)\s*:/g)].map(match => match[1])
  )
)

describe('typography role tokens', () => {
  it('defines the role tokens used by component rules', () => {
    expect(definedRoleTokens.size).toBeGreaterThan(0)
  })

  it('uses a defined --type-* role token for every font size outside :root', () => {
    const declarations = [...componentCss.matchAll(/font-size\s*:\s*([^;]+);/g)]
    expect(declarations.length).toBeGreaterThan(0)

    for (const [declaration, rawValue] of declarations) {
      const value = rawValue.trim()
      const match = value.match(/^var\((--[a-z0-9-]+)\)$/)
      expect(match, `${declaration} must use a typography role token`).not.toBeNull()
      const token = match?.[1] ?? ''
      expect(token, `${declaration} must use a --type-* role token`).toMatch(/^--type-/)
      expect(definedRoleTokens.has(token), `${declaration} uses undefined token ${token}`).toBe(true)
    }
  })

  it('uses no direct --text-* token outside :root', () => {
    expect(componentCss).not.toMatch(/var\(--text-[a-z0-9-]+\)/)
  })

  it('defines letter-spacing tokens and uses them for every letter-spacing rule', () => {
    const root = rootBlocks.join('\n')
    expect(root).toMatch(/--tracking-tight:\s*-0\.0\d+em/)
    expect(root).toMatch(/--tracking-wide:\s*0\.0\d+em/)

    const declared = new Set(
      [...root.matchAll(/(--tracking-[a-z0-9-]+)\s*:/g)].map(match => match[1])
    )
    expect(declared.has('--tracking-tight')).toBe(true)

    const declarations = [...componentCss.matchAll(/letter-spacing\s*:\s*([^;]+);/g)]
    expect(declarations.length).toBeGreaterThan(0)
    for (const [declaration, rawValue] of declarations) {
      const match = rawValue.trim().match(/^var\((--tracking-[a-z0-9-]+)\)$/)
      expect(match, `${declaration} must use a letter-spacing token`).not.toBeNull()
      expect(declared.has(match?.[1] ?? '')).toBe(true)
    }
  })

  it('uses Sora instead of the generic Inter font', () => {
    const root = rootBlocks.join('\n')
    const family = root.match(/--font-body:\s*([^;]+);/)
    expect(family?.[1]).toMatch(/^'Sora',/)
    expect(family?.[1]).not.toMatch(/Inter/)
  })
})

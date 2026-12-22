import { readFileSync } from 'node:fs'
import { resolve as resolvePath } from 'node:path'
import { describe, expect, it } from 'vitest'

// jsdom has no layout engine, so report geometry is always zero. These checks
// guard the CSS rule that reserves room for the floating close button, so a
// dialog title cannot overlap the close button at narrow widths.
const css = readFileSync(resolvePath(process.cwd(), 'styles/index.css'), 'utf8')

function ruleBody(selector: string): string {
  const pattern = selector
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\s+/g, '\\s+')
    .replace(/,/g, '\\s*,\\s*')
  const match = css.match(new RegExp(`${pattern}\\s*\\{([^}]*)\\}`))
  if (!match) throw new Error(`styles/index.css has no rule for ${selector}`)
  return match[1]
}

describe('dialog title and close button layout', () => {
  it('reserves room in the recipe viewer title row for the close button', () => {
    const row = ruleBody('.recipe-viewer-title-row')
    expect(row).toMatch(/padding-right:\s*calc\(var\(--touch-target-min\) \+ var\(--space-1\)\)/)
    expect(row).toMatch(/flex-wrap:\s*wrap/)
  })

  it('reserves room in the centred prompt titles for the close button', () => {
    for (const selector of ['.duplicate-prompt-modal h2', '.saved-limit-modal h2']) {
      const heading = ruleBody(selector)
      expect(heading, selector).toMatch(/padding:\s*0 calc\(var\(--touch-target-min\) \+ var\(--space-2\)\)/)
    }
  })

  it('keeps the floating close buttons positioned against the dialog corner', () => {
    expect(ruleBody('.recipe-viewer-close')).toMatch(/position:\s*absolute/)
    const shared = ruleBody('.duplicate-prompt-modal > .dialog-close, .saved-limit-modal > .dialog-close')
    expect(shared).toMatch(/position:\s*absolute/)
  })
})

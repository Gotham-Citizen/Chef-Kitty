import { describe, expect, it } from 'vitest'
import { isFramed } from './frameGuard'

describe('isFramed', () => {
  it('is false for a top-level page', () => {
    const win = { top: {} as Window, self: {} as Window }
    win.self = win.top
    expect(isFramed(win)).toBe(false)
  })

  it('is true when another window is on top', () => {
    const win = { top: {} as Window, self: {} as Window }
    expect(isFramed(win)).toBe(true)
  })
})

import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Modal from './Modal'

// jsdom has no layout, so every element reports zero client rects and the focus
// trap would find no focusable children. Give every element a visible rect.
beforeEach(() => {
  vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue(
    [{ width: 10, height: 10 }] as unknown as DOMRectList,
  )
})

afterEach(() => {
  vi.restoreAllMocks()
})

function Harness() {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <section data-testid="page">
        <button onClick={() => setOpen(true)}>Open dialog</button>
        <p>Page content</p>
      </section>
      <aside data-testid="decoration" aria-hidden="true">
        Decoration
      </aside>
      {open && (
        <Modal ariaLabel="Test dialog" onClose={() => setOpen(false)}>
          <button>First action</button>
          <button>Last action</button>
        </Modal>
      )}
    </div>
  )
}

describe('Modal', () => {
  it('marks the page background inert and aria-hidden, then restores both on close', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    const page = screen.getByTestId('page')
    const decoration = screen.getByTestId('decoration')

    expect(page).not.toHaveAttribute('inert')
    expect(page).not.toHaveAttribute('aria-hidden')

    await user.click(screen.getByRole('button', { name: 'Open dialog' }))

    for (const el of [page, decoration]) {
      expect(el).toHaveAttribute('inert')
      expect(el).toHaveAttribute('aria-hidden', 'true')
    }

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Both attributes are gone from the page...
    expect(page).not.toHaveAttribute('inert')
    expect(page).not.toHaveAttribute('aria-hidden')
    // ...and an aria-hidden the page already had is put back, not removed.
    expect(decoration).not.toHaveAttribute('inert')
    expect(decoration).toHaveAttribute('aria-hidden', 'true')
  })

  it('hides the page, traps focus, then restores focus and attributes on close', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    const page = screen.getByTestId('page')
    const opener = screen.getByRole('button', { name: 'Open dialog' })

    expect(page).not.toHaveAttribute('inert')
    expect(page).not.toHaveAttribute('aria-hidden')

    await user.click(opener)

    const dialog = screen.getByRole('dialog')
    const first = screen.getByRole('button', { name: 'First action' })
    const last = screen.getByRole('button', { name: 'Last action' })

    // Background content is inert and hidden from screen readers.
    expect(page).toHaveAttribute('inert')
    expect(page).toHaveAttribute('aria-hidden', 'true')
    expect(dialog.contains(document.activeElement)).toBe(true)

    // Tab from the last control wraps to the first, Shift+Tab wraps back.
    last.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(first)

    first.focus()
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(page).not.toHaveAttribute('inert')
    expect(page).not.toHaveAttribute('aria-hidden')
    expect(document.activeElement).toBe(opener)
    expect(page.contains(document.activeElement)).toBe(true)
  })
})

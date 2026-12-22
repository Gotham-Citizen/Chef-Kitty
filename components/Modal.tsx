import { useEffect, useRef } from "react"
import type { ReactNode } from "react"

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const modalStack: object[] = []

interface ModalProps {
  onClose: () => void
  overlayClassName?: string
  modalClassName?: string
  ariaLabel?: string
  children: ReactNode
}

export default function Modal({ onClose, overlayClassName = "", modalClassName = "", ariaLabel, children }: ModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null)
  const closeRef = useRef(onClose)

  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const panelEl = panelRef.current
    if (!panelEl) return
    const panel: HTMLDivElement = panelEl
    const token = {}
    modalStack.push(token)
    const previousFocus = document.activeElement

    // Hide everything outside this dialog from screen readers and the tab order.
    // Walk up from the panel and inert each sibling level, so nested dialogs
    // leave only the topmost one usable. `inert` covers modern browsers;
    // aria-hidden is the fallback for older ones.
    const hidden: Array<{ el: HTMLElement; ariaHidden: string | null }> = []
    let node: HTMLElement | null = panel
    while (node && node.parentElement && node.parentElement !== document.body) {
      const parent: HTMLElement = node.parentElement
      for (const sibling of Array.from(parent.children)) {
        if (sibling === node || !(sibling instanceof HTMLElement)) continue
        if (sibling.hasAttribute("inert")) continue
        hidden.push({ el: sibling, ariaHidden: sibling.getAttribute("aria-hidden") })
        sibling.setAttribute("inert", "")
        sibling.setAttribute("aria-hidden", "true")
      }
      node = parent
    }

    panel.focus()

    function getFocusableElements(): HTMLElement[] {
      return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
        .filter(el => el.getClientRects().length > 0)
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented) return
      if (modalStack[modalStack.length - 1] !== token) return

      if (e.key === "Escape") {
        e.preventDefault()
        closeRef.current()
      } else if (e.key === "Tab") {
        const focusable = getFocusableElements()
        if (focusable.length === 0) {
          e.preventDefault()
          panel.focus()
          return
        }
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        let target: HTMLElement | null = null
        if (!panel.contains(document.activeElement)) {
          target = e.shiftKey ? last : first
        } else if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
          target = last
        } else if (!e.shiftKey && document.activeElement === last) {
          target = first
        }
        if (target) {
          e.preventDefault()
          target.focus()
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("keydown", handleKeyDown)
      const index = modalStack.indexOf(token)
      if (index > -1) modalStack.splice(index, 1)
      for (const { el, ariaHidden } of hidden) {
        el.removeAttribute("inert")
        if (ariaHidden === null) el.removeAttribute("aria-hidden")
        else el.setAttribute("aria-hidden", ariaHidden)
      }
      if (previousFocus instanceof HTMLElement) previousFocus.focus()
    }
  }, [])

  return (
    <div className={overlayClassName} onClick={onClose}>
      <div
        className={modalClassName}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        tabIndex={-1}
        ref={panelRef}
        onClick={e => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}

/** True when the page is shown inside a frame (the top window is not this one). */
export function isFramed(win: { top: unknown; self: unknown } = window): boolean {
  return win.top !== win.self
}

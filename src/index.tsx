import { createRoot } from 'react-dom/client'
import App from "./App"
import { isFramed } from "./utils/frameGuard"

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Root element #root not found')

// `frame-ancestors 'none'` in public/_headers stops frames on Cloudflare Pages.
// This check stays as a second guard, for any host that drops that header.
if (isFramed()) {
    console.warn('[frame-guard] Refusing to render inside a frame.')
} else {
    const root = createRoot(rootElement)
    root.render(<App />)
}

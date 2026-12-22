import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// In dev, Vite injects an inline React Refresh script into index.html. The
// strict CSP in index.html would block it, so the dev server alone also allows
// inline scripts. The production build keeps `script-src 'self'`.
function relaxCspForDev(): Plugin {
  return {
    name: 'relax-csp-for-dev',
    apply: 'serve',
    transformIndexHtml(html: string) {
      return html.replace("script-src 'self';", "script-src 'self' 'unsafe-inline';")
    },
  }
}

function apiOrigin(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null
  try {
    return new URL(rawUrl).origin
  } catch {
    return null
  }
}

// Rewrites the CSP `connect-src` to the API origin taken from VITE_API_URL at
// build time, so the policy does not allow every https host. The dev server
// also needs ws/wss for HMR. A production build fails without VITE_API_URL; the
// dev server keeps the wide source policy and logs a warning.
function cspApiOrigin(command: 'build' | 'serve', origin: string | null): Plugin {
  return {
    name: 'csp-api-origin',
    transformIndexHtml(html: string) {
      const devSockets = command === 'serve' ? ' ws: wss:' : ''
      const connect = origin
        ? `connect-src 'self' ${origin}${devSockets};`
        : `connect-src 'self' https:${devSockets};`
      return html.replace(/connect-src 'self'[^;]*;/, connect)
    },
  }
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const origin = apiOrigin(env.VITE_API_URL)
  if (!origin) {
    if (command === 'build') {
      throw new Error('[csp] VITE_API_URL is not set. Set it before a production build so connect-src allows only the API origin.')
    }
    console.warn('[csp] VITE_API_URL is not set, so connect-src keeps allowing all https hosts (dev only)')
  }

  return {
    plugins: [react(), relaxCspForDev(), cspApiOrigin(command, origin)],
    // Cloudflare Pages serves the app from the domain root.
    base: '/',
  }
})

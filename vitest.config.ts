import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'components/**/*.test.tsx'],
    // CI has no .env, and the API client throws without VITE_API_URL. A fixed
    // URL here keeps the tests independent of a local .env; each test stubs
    // fetch itself.
    env: { VITE_API_URL: 'https://api.example.test/api/recipe' },
    // Only collected when --coverage is passed (npm run test:coverage),
    // so the plain `npm test` used by CI stays fast.
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}', 'components/**/*.{ts,tsx}'],
      exclude: [
        '**/*.test.{ts,tsx}',
        'src/test/**',
        'src/utils/locales/**',
        'src/vite-env.d.ts',
        'src/index.tsx',
      ],
    },
  },
})

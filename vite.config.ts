import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Relative, so the built app works from any folder, such as the one GitHub Pages gives a repository.
  base: './',
  plugins: [react()],
  build: {
    // Two pages: the one that presents the tool, at the root, and the tool itself, in app/.
    rolldownOptions: { input: { home: 'index.html', app: 'app/index.html' } },
  },
  test: {
    environment: 'jsdom',
    // Node ships its own localStorage, which would hide the one jsdom provides.
    execArgv: ['--no-experimental-webstorage'],
    // The ones in e2e/ need a browser: Playwright runs those.
    include: ['src/**/*.test.ts'],
  },
})

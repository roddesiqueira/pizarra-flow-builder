import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Node ships its own localStorage, which would hide the one jsdom provides.
  test: { environment: 'jsdom', execArgv: ['--no-experimental-webstorage'] },
})

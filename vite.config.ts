import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { serviceWorker } from './pwa/plugin.ts'

export default defineConfig({
  plugins: [react(), serviceWorker()],
  // Relative asset paths: the build runs from any sub-path (e.g. GitHub Pages).
  base: './',
  // Tone.js alone is ~400 kB minified (~120 kB gzipped).
  build: { chunkSizeWarningLimit: 700 },
})

/// <reference types="vitest" />
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// Baut die Oberflaeche nach dist/ und richtet Vitest ein.
// jsdom ist noetig, weil die Tests Komponenten in einem DOM haengen,
// ohne dass dafuer ein echter Browser startet.
export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'jsdom'
  }
})

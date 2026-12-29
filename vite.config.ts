import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
// Vite config. codeSplitting is off so all JS stays in one file; that keeps
// the Capacitor plugin chunks inside the single-file web demo build.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  build: { rollupOptions: { output: { codeSplitting: false } } },
})

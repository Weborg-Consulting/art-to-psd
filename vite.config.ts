import { defineConfig } from 'vite'

// Served from https://<owner>.github.io/<repo>/, so assets use relative paths.
export default defineConfig({
  base: './',
  build: { target: 'es2022', sourcemap: true },
})

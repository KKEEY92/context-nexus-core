import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: { outDir: 'dist/app', target: 'es2022', assetsInlineLimit: 0, sourcemap: false },
  test: { include: ['test/**/*.test.ts'], environment: 'node', passWithNoTests: false },
})

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { headers, offline, strictPage } from './build/plugins.ts'

export default defineConfig({
  plugins: [react(), tailwindcss(), strictPage(), offline()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 1000 },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['onnxruntime-web', '@embedpdf/pdfium'] },
  server: { port: 5200, strictPort: true, headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' }, proxy: { '/api': 'http://127.0.0.1:8200' } },
  preview: { headers },
  // Tests of the page start with: // @vitest-environment jsdom
  test: { include: ['src/**/*.test.{ts,tsx}'], maxWorkers: 4, environment: 'node', setupFiles: './src/test-setup.ts', testTimeout: 30_000 },
})

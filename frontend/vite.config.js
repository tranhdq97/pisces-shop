import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
  // Chunks follow the lazy routes in App.jsx: charts, for example, load only with the pages that draw them.
  test: { include: ['src/**/*.test.js'] },
})

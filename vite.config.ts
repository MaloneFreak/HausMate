import { defineConfig } from 'vite'

export default defineConfig({
  // `npm run dev` runs the API next to Vite. The app only ever talks to its own address.
  server: { proxy: { '/api': 'http://localhost:8787' } },
})

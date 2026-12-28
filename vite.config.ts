import { defineConfig } from 'vite'

// `npm run dev` runs the API next to Vite. The API refuses requests from other
// addresses, so the proxy has to introduce itself with the API's own.
const api = 'http://localhost:8787'

export default defineConfig({
  server: { proxy: { '/api': { target: api, changeOrigin: true, headers: { origin: api } } } },
})

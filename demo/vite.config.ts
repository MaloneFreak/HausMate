// Builds the demo into one HTML file that works anywhere, with no server.
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const oneFile = (): Plugin => ({
  name: 'one-file',
  generateBundle: { order: 'post', handler(_, bundle) {
    const page = Object.values(bundle).find((file) => file.fileName.endsWith('.html'))
    if (page?.type !== 'asset') return
    let html = String(page.source)
    for (const [name, file] of Object.entries(bundle)) {
      if (file === page) continue
      if (file.type === 'chunk') {
        const code = file.code.replaceAll('</script', '<\\/script')
        html = html
          .replace(new RegExp(`<script[^>]*${file.fileName}[^>]*></script>`), '')
          .replace('</body>', () => `<script type="module">${code}</script></body>`)
      } else if (name.endsWith('.css')) {
        html = html.replace(new RegExp(`<link[^>]*${file.fileName}[^>]*>`), () => `<style>${file.source}</style>`)
      }
      delete bundle[name]
    }
    page.source = html
  } },
})

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  publicDir: false,
  plugins: [oneFile()],
  build: {
    outDir: '../dist-demo',
    emptyOutDir: true,
    assetsInlineLimit: () => true,
    modulePreload: false,
    chunkSizeWarningLimit: 4000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})

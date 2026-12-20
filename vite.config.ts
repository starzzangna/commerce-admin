import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig(({ mode }) => {
  const pages = mode === 'pages'
  return {
    base: pages ? '/commerce-admin/' : '/',
    build: { outDir: pages ? 'dist-pages' : 'dist' },
    plugins: [
      react(),
      {
        name: 'demo-policy',
        transformIndexHtml(html) {
          return pages
            ? html.replace(
                '<head>',
                `<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'self';"/>`,
              )
            : html
        },
      },
    ],
  }
})

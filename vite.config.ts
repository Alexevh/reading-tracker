import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

// Solo en el sitio compilado: el navegador bloquea cualquier conexión a otro servidor,
// salvo Open Library, que sirve sus portadas desde archive.org.
const csp = {
  name: 'csp',
  apply: 'build' as const,
  transformIndexHtml: () => [
    {
      tag: 'meta',
      injectTo: 'head-prepend' as const,
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: "default-src 'self'; connect-src 'self' https://openlibrary.org https://covers.openlibrary.org https://archive.org https://*.archive.org; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; form-action 'none'",
      },
    },
  ],
}

// Base relativa: funciona igual en la raíz de un dominio y en GitHub Pages (/reading-tracker/).
export default defineConfig({
  base: './',
  // Nada incrustado como data:, que la política de seguridad bloquearía para las fuentes.
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 800 },
  plugins: [
    react(),
    tailwindcss(),
    csp,
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'The Library Quest',
        short_name: 'Library Quest',
        description: 'Tu aventura personal de lectura, página a página.',
        lang: 'es',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#14100c',
        theme_color: '#14100c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [{ name: 'Registrar lectura', url: './#/registrar' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        globIgnores: ['**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese,math,symbols}-*.woff2'],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
})

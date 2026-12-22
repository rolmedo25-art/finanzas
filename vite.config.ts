import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build`        → app instalable (PWA) para publicar en GitHub Pages
// `npm run build:preview` → un solo archivo HTML para vista previa
const version = new Date().toISOString().slice(0, 16).replace('T', ' ')

export default defineConfig(({ mode }) => ({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: mode === 'preview' ? { alias: { 'virtual:pwa-register': fileURLToPath(new URL('./src/pwa-stub.ts', import.meta.url)) } } : undefined,
  plugins: [
    react(),
    mode === 'preview'
      ? viteSingleFile()
      : VitePWA({
          registerType: 'autoUpdate',
          includeAssets: ['apple-touch-icon.png'],
          manifest: {
            name: 'Finanzas Personales',
            short_name: 'Finanzas',
            lang: 'es',
            start_url: './',
            scope: './',
            display: 'standalone',
            background_color: '#F4F5F7',
            theme_color: '#F4F5F7',
            icons: [
              { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          },
          workbox: { globPatterns: ['**/*.{js,css,html,png,svg}'], cleanupOutdatedCaches: true, clientsClaim: true, skipWaiting: true },
        }),
  ],
  build: { outDir: mode === 'preview' ? 'dist-preview' : 'dist' },
}))

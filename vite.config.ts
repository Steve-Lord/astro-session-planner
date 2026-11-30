/// <reference types="vitest/config" />
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { skyImageCaching } from './src/lib/sky/skyImageCache.ts'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [
    // Unit tests compile rune modules as client code (see `resolve` below).
    svelte({ dynamicCompileOptions: () => (process.env.VITEST ? { generate: 'client' } : undefined) }),
    VitePWA({
      registerType: 'autoUpdate',
      // globPatterns already precache every public asset (catalog, icons, favicon); listing them again
      // via includeAssets / manifest icons only duplicated precache entries (M7).
      includeManifestIcons: false,
      workbox: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,json,png}'],
        runtimeCaching: [skyImageCaching],
      },
      manifest: {
        name: 'Astro Session Planner',
        short_name: 'Session Planner',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#0b1020',
        theme_color: '#0b1020',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      },
    }),
  ],
  // Unit tests load Svelte's client runtime, so rune stores are reactive there as in the app.
  ...(process.env.VITEST ? { resolve: { conditions: ['browser'] }, ssr: { resolve: { conditions: ['browser'] } } } : {}),
  test: {
    include: ['tests/unit/**/*.test.ts'],
  },
})

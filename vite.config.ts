/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { configDefaults } from 'vitest/config';

// Rutas relativas: el juego funciona en GitHub Pages (/garden-crawler/) o en cualquier carpeta.
export default defineConfig({
  base: './',
  // Las pruebas de interfaz (Playwright) viven en test/e2e y no las corre Vitest.
  test: { exclude: [...configDefaults.exclude, 'test/e2e/**'] },
  build: {
    rollupOptions: {
      input: { main: 'index.html', bd: 'bugs-dungeon/index.html' },
    },
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Guerra en el jardín',
        short_name: 'Jardín',
        description: 'Juego táctico de cartas para una persona.',
        lang: 'es',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#1f2a1c',
        theme_color: '#1f2a1c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // Bugs Dungeon no se guarda en el SW de Garden Crawler: siempre se carga la última versión publicada.
        globIgnores: ['bugs-dungeon/**', 'bd/**', 'assets/bd-*'],
        // Bugs Dungeon tiene su propia página: que el SW de Garden Crawler no la reemplace por index.html.
        navigateFallbackDenylist: [/bugs-dungeon/],
      },
    }),
  ],
});

import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import packageJson from './package.json';

// https://vitejs.dev/config/
export default defineConfig({
  // Resolve built files relative to the directory where the app is deployed.
  base: './',
  define: {
    // Injects the version as a global variable.
    // JSON.stringify is required so it outputs as a string literal: '"1.0.0"'
    '__APP_VERSION__': JSON.stringify(packageJson.version),
  },
  plugins: [preact(), {
      name: 'app-version',
      // Expose the deployed package version to App Router without running this app.
      transformIndexHtml() {
        return [{
          tag: 'meta',
          attrs: { name: 'app-version', content: packageJson.version },
        }];
      },
    }, VitePWA({
    registerType: 'autoUpdate',
    injectRegister: false,

    includeAssets: ['icon.svg'],

    manifest: {
      name: 'Forbidden Tools',
      short_name: 'Forbidden Tools',
      description: 'GM tools for Forbidden Lands TRPG',
      theme_color: '#1C6A73',
      background_color: '#1C6A73',
      display: 'standalone',
      icons: [
        { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        { src: 'icon-48.png', sizes: '48x48', type: 'image/png' },
        { src: 'icon-72.png', sizes: '72x72', type: 'image/png' },
        { src: 'icon-144.png', sizes: '144x144', type: 'image/png' },
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icon-192-maskable.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
        { src: 'icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
      start_url: './',
      scope: './',
    },

    workbox: {
      globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
      cleanupOutdatedCaches: true,
      clientsClaim: true,
    },

    devOptions: {
      enabled: false,
      navigateFallback: 'index.html',
      suppressWarnings: true,
      type: 'module',
    },
  })],
})

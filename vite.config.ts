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
  plugins: [preact(), VitePWA({
    registerType: 'autoUpdate',
    injectRegister: false,

    pwaAssets: {
      disabled: false,
      config: true,
    },

    manifest: {
      name: 'Forbidden Tools',
      short_name: 'forbidden-tools',
      description: 'GM tools for Forbidden Lands TRPG',
      theme_color: '#1C6A73',
      background_color: '#1C6A73',
      //background_color: '#A9D1C1',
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

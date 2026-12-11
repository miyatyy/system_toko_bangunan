import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isKatalogWebsite = mode === 'katalog';

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(!isKatalogWebsite
        ? [
            VitePWA({
              registerType: 'autoUpdate',
              includeAssets: ['favicon.svg', 'icons/icon-192.svg', 'icons/icon-512.svg'],
              manifest: {
                name: 'MandorStok - Toko Bahan Bangunan',
                short_name: 'MandorStok',
                description:
                  'Aplikasi PWA manajemen stok, harga, dan kasir cepat Toko Bahan Bangunan dengan arsitektur Offline-First & Auto-Sync.',
                theme_color: '#0f172a',
                background_color: '#f8fafc',
                display: 'standalone',
                orientation: 'portrait-primary',
                start_url: '/',
                scope: '/',
                lang: 'id',
                icons: [
                  {
                    src: '/icons/icon-192.svg',
                    sizes: '192x192',
                    type: 'image/svg+xml',
                    purpose: 'any maskable',
                  },
                  {
                    src: '/icons/icon-512.svg',
                    sizes: '512x512',
                    type: 'image/svg+xml',
                    purpose: 'any maskable',
                  },
                ],
              },
              workbox: {
                globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
                cleanupOutdatedCaches: true,
                clientsClaim: true,
                skipWaiting: true,
              },
              devOptions: {
                enabled: true,
              },
            }),
          ]
        : []),
    ],
  };
});

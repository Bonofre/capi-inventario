import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icono.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Capi Hogar',
        short_name: 'Capi Hogar',
        description: 'Inventario, compras y gastos de la casa',
        lang: 'es-CL',
        start_url: '/',
        display: 'standalone',
        background_color: '#f0faf8',
        theme_color: '#0e7c70',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-mascara-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // La API y su documentación las sirve el backend, nunca la PWA
        navigateFallbackDenylist: [/^\/api/, /^\/docs/, /^\/redoc/, /^\/openapi\.json/],
      },
    }),
  ],
  server: {
    // En desarrollo la API corre aparte (docker compose o uvicorn en el puerto 8001)
    proxy: { '/api': 'http://localhost:8001' },
  },
});

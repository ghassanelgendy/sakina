import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Registered manually in src/main.tsx ONLY outside native Capacitor Android WebView,
      // so Workbox never clashes with Capacitor's local https://localhost asset server.
      injectRegister: false,
      includeAssets: ['icon-192.png', 'icon-512.png', 'favicon.ico', 'favicon.svg', 'favicon-96x96.png', 'apple-touch-icon.png', 'data/*.gz', 'audio/*.mp3'],
      manifest: {
        name: 'سكينة — القرآن والأذكار',
        short_name: 'سكينة',
        description: 'تطبيق لحفظ ومراجعة القرآن الكريم وقراءة الأذكار اليومية، يعمل بالكامل بدون إنترنت.',
        lang: 'ar',
        dir: 'rtl',
        start_url: '/',
        display: 'standalone',
        background_color: '#0c1613',
        theme_color: '#1c6b52',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell + fonts precached at build time; Quran API/audio handled by
        // separate runtime caches below since they're large and page-addressed.
        globPatterns: ['**/*.{js,css,html,woff2,gz,mp3,svg,png}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        // Make a new deployment take over immediately instead of waiting for every
        // open tab to close first, and drop precache entries from prior builds —
        // without this, a tab left open (or one that navigates back via an OAuth
        // redirect) can keep running a stale service worker + old bundle
        // indefinitely, silently missing things like newly-configured auth.
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Quran text/tafsir pages — cache-first so once a page has been
            // viewed (or bulk-downloaded), it never needs the network again.
            urlPattern: /^https:\/\/api\.alquran\.cloud\/v1\/(page|surah|quran)\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'quran-api-cache',
              expiration: { maxEntries: 700, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Recitation audio — cache-first, capped since full-Quran audio per
            // reciter is large; least-recently-used entries are evicted first.
            urlPattern: /^https:\/\/everyayah\.com\/data\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'quran-audio-cache',
              expiration: { maxEntries: 1500, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  optimizeDeps: {
    // ONNX Runtime loads its own .wasm modules at runtime; pre-bundling breaks the URLs.
    exclude: ['onnxruntime-web', '@tilawa/core'],
  },
  server: {
    port: 5174,
    proxy: {
      // Mirrors the `/tilawa` rewrite in vercel.json (Quran recitation model downloads).
      '/tilawa': {
        target: 'https://tilawa.dev',
        changeOrigin: true,
        rewrite: (p: string) => p.replace(/^\/tilawa/, '/v1'),
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-gsap': ['gsap', '@gsap/react'],
          'vendor-adhan': ['adhan'],
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-query': ['@tanstack/react-query'],
          'vendor-icons': ['lucide-react'],
        },
      },
    },
  },
});

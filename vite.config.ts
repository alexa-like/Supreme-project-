import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({mode}) => {
  const isAdminBuild = mode === 'admin' || process.env.VITE_APP_TARGET === 'admin';
  const isCapacitorBuild = process.env.CAPACITOR_BUILD === 'true';
  const outDirName = isAdminBuild ? 'dist-admin' : 'dist';

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(isAdminBuild
        ? [
            {
              name: 'isolated-admin-entry',
              resolveId(source: string) {
                if (
                  source === '/src/main.tsx' ||
                  source === './src/main.tsx' ||
                  source.endsWith('/src/main.tsx')
                ) {
                  return path.resolve(__dirname, 'src/main-admin.tsx');
                }
                return null;
              },
              transformIndexHtml: {
                order: 'pre' as const,
                handler(html: string) {
                  return html
                    .replace(
                      /<title>[\s\S]*?<\/title>/i,
                      '<title>Supreme Admin | Operations Console</title>'
                    )
                    .replace('/src/main.tsx', '/src/main-admin.tsx');
                },
              },
            },
          ]
        : []),
      ...(!isCapacitorBuild && !isAdminBuild
        ? [
            VitePWA({
              registerType: 'autoUpdate',
              includeAssets: [
                'icon.svg',
                'apple-touch-icon.png',
                'pwa-192x192.png',
                'pwa-512x512.png',
                'sw-push.js',
              ],
              manifest: {
                id: '/',
                name: 'Supreme Talented Spiritual Home',
                short_name: 'Supreme Home',
                description:
                  'Traditional Nigerian herbal wellness storefront, order tracker, and consultation platform.',
                theme_color: '#143326',
                background_color: '#FAF8F4',
                display: 'standalone',
                start_url: '/',
                scope: '/',
                icons: [
                  {
                    src: '/pwa-192x192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/pwa-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/pwa-maskable-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                ],
              },
              workbox: {
                importScripts: ['/sw-push.js'],
                maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
                globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff,woff2}'],
                navigateFallbackDenylist: [
                  /^\/api\//,
                  /^\/uploads\//,
                  /^\/sitemap\.xml$/,
                  /^\/robots\.txt$/,
                  /^\/\.well-known\//,
                ],
                runtimeCaching: [
                  {
                    urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'google-fonts-cache',
                      expiration: {
                        maxEntries: 10,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                    },
                  },
                  {
                    urlPattern:
                      /^\/api\/(storefront|products|settings|delivery-zones|faqs|gallery)$/i,
                    handler: 'NetworkFirst',
                    options: {
                      cacheName: 'storefront-api-cache',
                      expiration: {
                        maxEntries: 20,
                        maxAgeSeconds: 60 * 60 * 24,
                      },
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                    },
                  },
                ],
              },
              devOptions: {
                enabled: false,
                type: 'module',
              },
            }),
          ]
        : []),
      // Copies src/assets into the target build directory so root-relative URLs like
      // "/src/assets/images/..." still resolve in production bundles.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const targetDir = path.resolve(__dirname, outDirName);
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(targetDir, 'src/assets');
          if (fs.existsSync(targetDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      outDir: outDirName,
      emptyOutDir: true,
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

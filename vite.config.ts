import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// BASE permite publicar en una subruta (p. ej. GitHub Pages: /CodexGPT/)
const base = process.env.BASE ?? '/'

export default defineConfig(({ mode }) => {
  // mode "artifact": un solo JS sin PWA, para empaquetarlo en una página de artefacto de Claude
  const artifact = mode === 'artifact'
  return {
  base,
  build: {
    // El artefacto es un solo archivo: la fuente va dentro del CSS
    ...(artifact ? { assetsInlineLimit: 200_000 } : {}),
    outDir: artifact ? 'dist-artifact' : 'dist',
    chunkSizeWarningLimit: artifact ? 2000 : 500,
    rollupOptions: {
      output: {
        ...(artifact
          ? { inlineDynamicImports: true }
          : {
              manualChunks: {
                vendor: ['react', 'react-dom', 'dexie', 'dexie-react-hooks', 'date-fns'],
              },
            }),
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      disable: artifact,
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Mi Vida',
        short_name: 'Mi Vida',
        description: 'Cuánto podés gastar hoy y en qué se va la plata',
        lang: 'es-AR',
        theme_color: '#0b0f17',
        background_color: '#0b0f17',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
}
})

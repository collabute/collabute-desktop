import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

/**
 * Strips the `crossorigin` attribute from <script> and <link> tags in the built HTML.
 * When Electron loads pages via loadFile (file:// protocol), the crossorigin attribute
 * triggers CORS mode which silently fails because file:// has a null origin.
 * This causes all scripts/styles to fail loading → black screen in the packaged app.
 */
function removeCrossOrigin(): Plugin {
  return {
    name: 'remove-crossorigin',
    enforce: 'post',
    transformIndexHtml(html) {
      return html.replace(/ crossorigin/g, '')
    },
  }
}

export default defineConfig({
  // Relative base so script/style URLs work when loading via loadFile (packaged DMG)
  base: './',
  plugins: [react(), removeCrossOrigin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@renderer': path.resolve(__dirname, 'src/renderer'),
      '@shared': path.resolve(__dirname, 'src/shared'),
    },
  },
  build: {
    rollupOptions: {
      input: {
        main_window: path.resolve(__dirname, 'index.html'),
      },
    },
    // Enable minification
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: false, // Keep console in dev, can be enabled in production
        drop_debugger: true,
      },
    },
    // Optimize chunk size
    chunkSizeWarningLimit: 1000, // 1MB warning threshold
  },
})

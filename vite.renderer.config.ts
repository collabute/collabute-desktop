import { build, defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

const bundleDir = process.env.MAIN_WINDOW_VITE_BUNDLE_DIR ?? ".vite";
const outDir = path.resolve(__dirname, bundleDir, "renderer", "main_window");
const protocolScheme =
  process.env.COLLABUTE_PROTOCOL_SCHEME ?? "collabute";

/**
 * Strips the `crossorigin` attribute from <script> and <link> tags in the built HTML.
 * When Electron loads pages via loadFile (file:// protocol), the crossorigin attribute
 * triggers CORS mode which silently fails because file:// has a null origin.
 * This causes all scripts/styles to fail loading → black screen in the packaged app.
 */
function removeCrossOrigin(): Plugin {
  return {
    name: "remove-crossorigin",
    enforce: "post",
    transformIndexHtml(html) {
      return html.replace(/ crossorigin/g, "");
    },
  };
}

/**
 * The Windows voice HUD page (hud.html, src/renderer/hud): a few KB, no
 * React. Built on its own beside index.html, so the main window's bundle
 * stays exactly as it was. The dev server serves hud.html as it is.
 */
function hudPage(): Plugin {
  return {
    name: "collabute-hud-page",
    apply: "build",
    async closeBundle() {
      await build({
        configFile: false,
        root: __dirname,
        base: "./",
        logLevel: "warn",
        plugins: [removeCrossOrigin()],
        build: {
          outDir,
          emptyOutDir: false,
          copyPublicDir: false,
          modulePreload: { polyfill: false },
          rollupOptions: {
            input: { hud: path.resolve(__dirname, "hud.html") },
          },
        },
      });
    },
  };
}

export default defineConfig({
  define: {
    "import.meta.env.VITE_COLLABUTE_PROTOCOL_SCHEME": JSON.stringify(
      protocolScheme
    ),
  },
  // Relative base so script/style URLs work when loading via loadFile (packaged DMG)
  base: "./",
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
  plugins: [react(), removeCrossOrigin(), hudPage()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@renderer": path.resolve(__dirname, "src/renderer"),
      "@shared": path.resolve(__dirname, "src/shared"),
    },
  },
  build: {
    outDir,
    emptyOutDir: false,
    rollupOptions: {
      input: {
        main_window: path.resolve(__dirname, "index.html"),
      },
      onwarn(warning, warn) {
        // Suppress eval warning from @protobufjs/inquire - this is a known issue
        // with protobufjs that uses eval for dynamic require, which is safe in Electron
        if (
          warning.code === "EVAL" &&
          warning.id?.includes("@protobufjs/inquire")
        ) {
          return;
        }
        warn(warning);
      },
    },
    // Enable minification
    minify: "terser",
    terserOptions: {
      compress: {
        drop_console: false, // Keep console in dev, can be enabled in production
        drop_debugger: true,
      },
    },
    // Optimize chunk size
    chunkSizeWarningLimit: 1000, // 1MB warning threshold
  },
});

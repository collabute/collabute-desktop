import { build, defineConfig, type Plugin } from "vite";
import path from "node:path";

const bundleDir = process.env.MAIN_WINDOW_VITE_BUNDLE_DIR ?? ".vite";
const outDir = path.resolve(__dirname, bundleDir, "build");

/**
 * Narrow preloads for single-purpose windows, each built beside preload.js
 * whenever the main preload is (Forge builds one preload per config), in dev
 * and release:
 * - hud-preload.js: the Windows voice HUD (src/preload/hud.ts);
 * - year-in-review-poster-preload.js: the offscreen share-poster window
 *   (src/preload/year-in-review-poster.ts).
 */
const NARROW_PRELOADS = [
  { entry: "src/preload/hud.ts", file: "hud-preload.js" },
  {
    entry: "src/preload/year-in-review-poster.ts",
    file: "year-in-review-poster-preload.js",
  },
];

function narrowPreloads(): Plugin {
  return {
    name: "collabute-narrow-preloads",
    apply: "build",
    async closeBundle() {
      for (const { entry, file } of NARROW_PRELOADS) {
        await build({
          configFile: false,
          logLevel: "warn",
          build: {
            ssr: path.resolve(__dirname, entry),
            outDir,
            emptyOutDir: false,
            minify: false,
            copyPublicDir: false,
            rollupOptions: {
              external: ["electron"],
              output: {
                entryFileNames: file,
                format: "cjs",
                inlineDynamicImports: true,
              },
            },
          },
        });
      }
    },
  };
}

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@shared": path.resolve(__dirname, "src/shared"),
    },
  },
  plugins: [narrowPreloads()],
  build: {
    ssr: path.resolve(__dirname, "src/preload/index.ts"),
    outDir,
    emptyOutDir: false,
    rollupOptions: {
      output: {
        entryFileNames: "preload.js",
        format: "cjs",
      },
    },
  },
});

import { build, defineConfig, type Plugin } from "vite";
import path from "node:path";

const bundleDir = process.env.MAIN_WINDOW_VITE_BUNDLE_DIR ?? ".vite";
const outDir = path.resolve(__dirname, bundleDir, "build");

/**
 * The Windows voice HUD has its own, much narrower preload
 * (src/preload/hud.ts). Forge builds one preload per config, so this one is
 * built beside preload.js whenever the main preload is, in dev and release.
 */
function hudPreload(): Plugin {
  return {
    name: "collabute-hud-preload",
    apply: "build",
    async closeBundle() {
      await build({
        configFile: false,
        logLevel: "warn",
        build: {
          ssr: path.resolve(__dirname, "src/preload/hud.ts"),
          outDir,
          emptyOutDir: false,
          minify: false,
          copyPublicDir: false,
          rollupOptions: {
            external: ["electron"],
            output: {
              entryFileNames: "hud-preload.js",
              format: "cjs",
              inlineDynamicImports: true,
            },
          },
        },
      });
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
  plugins: [hudPreload()],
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

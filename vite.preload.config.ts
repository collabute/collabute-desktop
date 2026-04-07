import { defineConfig } from "vite";
import path from "node:path";

const bundleDir = process.env.MAIN_WINDOW_VITE_BUNDLE_DIR ?? ".vite";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@shared": path.resolve(__dirname, "src/shared"),
    },
  },
  build: {
    ssr: path.resolve(__dirname, "src/preload/index.ts"),
    outDir: path.resolve(__dirname, bundleDir, "build"),
    emptyOutDir: false,
    rollupOptions: {
      output: {
        entryFileNames: "preload.js",
        format: "cjs",
      },
    },
  },
});

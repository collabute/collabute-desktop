import { defineConfig, loadEnv } from "vite";
import path from "node:path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
        "@main": path.resolve(__dirname, "src/main"),
        "@shared": path.resolve(__dirname, "src/shared"),
      },
    },
    define: {
      // Inject environment variables at build time
      // Fallback to process.env when .env is moved (e.g. dev/uat/production builds)
      "process.env.COLLABUTE_API_URL": JSON.stringify(
        env.COLLABUTE_API_URL ?? process.env.COLLABUTE_API_URL
      ),
      "process.env.COLLABUTE_WS_URL": JSON.stringify(
        env.COLLABUTE_WS_URL ?? process.env.COLLABUTE_WS_URL
      ),
      "process.env.COLLABUTE_UPDATE_URL": JSON.stringify(
        env.COLLABUTE_UPDATE_URL ?? process.env.COLLABUTE_UPDATE_URL
      ),
      "process.env.COLLABUTE_UPDATE_BASE_URL": JSON.stringify(
        env.COLLABUTE_UPDATE_BASE_URL ?? process.env.COLLABUTE_UPDATE_BASE_URL
      ),
      "process.env.COLLABUTE_RELEASE_ENV": JSON.stringify(
        env.COLLABUTE_RELEASE_ENV ?? process.env.COLLABUTE_RELEASE_ENV
      ),
      // PostHog for main process logging
      "process.env.POSTHOG_API_KEY": JSON.stringify(
        env.POSTHOG_API_KEY ?? process.env.POSTHOG_API_KEY
      ),
      "process.env.POSTHOG_HOST": JSON.stringify(
        env.POSTHOG_HOST ?? process.env.POSTHOG_HOST
      ),
    },
    build: {
      rollupOptions: {
        external: ["bufferutil", "utf-8-validate"],
      },
    },
    optimizeDeps: {
      exclude: ["bufferutil", "utf-8-validate"],
    },
  };
});

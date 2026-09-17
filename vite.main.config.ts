import { defineConfig, loadEnv } from "vite";
import path from "node:path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const bundleDir =
    env.MAIN_WINDOW_VITE_BUNDLE_DIR ??
    process.env.MAIN_WINDOW_VITE_BUNDLE_DIR ??
    ".vite";
  const mainWindowViteDevServerUrl =
    env.MAIN_WINDOW_VITE_DEV_SERVER_URL ??
    process.env.MAIN_WINDOW_VITE_DEV_SERVER_URL;
  const mainWindowViteName =
    env.MAIN_WINDOW_VITE_NAME ?? process.env.MAIN_WINDOW_VITE_NAME;
  const defineValues: Record<string, string> = {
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
    "process.env.COLLABUTE_PRODUCT_NAME": JSON.stringify(
      env.COLLABUTE_PRODUCT_NAME ?? process.env.COLLABUTE_PRODUCT_NAME
    ),
    "process.env.COLLABUTE_APP_BUNDLE_ID": JSON.stringify(
      env.COLLABUTE_APP_BUNDLE_ID ?? process.env.COLLABUTE_APP_BUNDLE_ID
    ),
    "process.env.COLLABUTE_PROTOCOL_SCHEME": JSON.stringify(
      env.COLLABUTE_PROTOCOL_SCHEME ?? process.env.COLLABUTE_PROTOCOL_SCHEME
    ),
    "process.env.COLLABUTE_AUTH_CLIENT": JSON.stringify(
      env.COLLABUTE_AUTH_CLIENT ?? process.env.COLLABUTE_AUTH_CLIENT
    ),
    "process.env.COLLABUTE_UPDATER_CACHE_DIR": JSON.stringify(
      env.COLLABUTE_UPDATER_CACHE_DIR ?? process.env.COLLABUTE_UPDATER_CACHE_DIR
    ),
    // PostHog for main process logging
    "process.env.POSTHOG_API_KEY": JSON.stringify(
      env.POSTHOG_API_KEY ?? process.env.POSTHOG_API_KEY
    ),
    "process.env.POSTHOG_HOST": JSON.stringify(
      env.POSTHOG_HOST ?? process.env.POSTHOG_HOST
    ),
    // TypeSafe live-coach trial (local only; never ship the key)
    "process.env.TYPESAFE_API_KEY": JSON.stringify(
      env.TYPESAFE_API_KEY ?? process.env.TYPESAFE_API_KEY
    ),
    "process.env.TYPESAFE_LIVE_COACH": JSON.stringify(
      env.TYPESAFE_LIVE_COACH ?? process.env.TYPESAFE_LIVE_COACH
    ),
  };

  if (mainWindowViteDevServerUrl !== undefined) {
    defineValues.MAIN_WINDOW_VITE_DEV_SERVER_URL = JSON.stringify(
      mainWindowViteDevServerUrl
    );
  }

  if (mainWindowViteName !== undefined) {
    defineValues.MAIN_WINDOW_VITE_NAME = JSON.stringify(mainWindowViteName);
  }

  if (bundleDir !== undefined) {
    defineValues.MAIN_WINDOW_VITE_BUNDLE_DIR = JSON.stringify(bundleDir);
  }

  return {
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
        "@main": path.resolve(__dirname, "src/main"),
        "@shared": path.resolve(__dirname, "src/shared"),
      },
    },
    define: defineValues,
    ssr: {
      // Forge's Vite packaging path is producing an app without node_modules,
      // so the main bundle must carry its runtime deps itself.
      noExternal: true,
      external: ["electron", "@ban-dal/os-bridge"],
    },
    build: {
      ssr: path.resolve(__dirname, "src/main/index.ts"),
      outDir: path.resolve(__dirname, bundleDir, "build"),
      emptyOutDir: false,
      rollupOptions: {
        external: [
          "electron",
          "bufferutil",
          "utf-8-validate",
          "@ban-dal/os-bridge",
        ],
        output: {
          entryFileNames: "index.js",
          format: "cjs",
        },
      },
    },
    optimizeDeps: {
      exclude: ["electron", "bufferutil", "utf-8-validate", "@ban-dal/os-bridge"],
    },
  };
});

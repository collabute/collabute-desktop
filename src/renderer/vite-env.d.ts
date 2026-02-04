/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_POSTHOG_API_KEY?: string;
  readonly VITE_POSTHOG_HOST?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// PostHog module declaration
declare module "posthog-js/dist/module.full.no-external.js" {
  import posthog from "posthog-js";
  export default posthog;
}

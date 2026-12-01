/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_POSTHOG_API_KEY?: string;
  readonly VITE_POSTHOG_HOST?: string;
  /** "1" in builds made with COLLABUTE_NO_ANALYTICS=1: no usage events (build-with-env.sh). */
  readonly VITE_COLLABUTE_NO_ANALYTICS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// PostHog module declaration
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
declare module "posthog-js/dist/module.full.js" {
  // eslint-disable-next-line import/no-unresolved
  // eslint-disable-next-line import/no-named-as-default
  import posthog from "posthog-js";
  export default posthog;
}

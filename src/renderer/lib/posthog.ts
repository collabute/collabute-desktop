/**
 * PostHog Analytics initialization
 * Uses the full bundle (module.full.no-external.js) due to Electron's context isolation
 */

// eslint-disable-next-line import/no-unresolved
import posthog from "posthog-js/dist/module.full.no-external.js";

let isInitialized = false;

/**
 * Initialize PostHog analytics
 * Only initializes if API key is present (graceful degradation)
 */
export function initPostHog(): void {
  const apiKey = import.meta.env.VITE_POSTHOG_API_KEY;
  const host = import.meta.env.VITE_POSTHOG_HOST ?? "https://us.i.posthog.com";

  if (!apiKey) {
    console.warn("PostHog API key not found. Analytics disabled.");
    return;
  }

  if (isInitialized) {
    console.warn("PostHog already initialized.");
    return;
  }

  try {
    posthog.init(apiKey, {
      api_host: host,
      // Disable autocapture for Electron apps (we'll track manually)
      autocapture: true,
      // Capture pageviews manually since Electron doesn't have real pages
      capture_pageview: false,
      // Persist across sessions
      persistence: "localStorage",
    });

    isInitialized = true;
    console.log("PostHog initialized successfully");
  } catch (error) {
    console.error("Failed to initialize PostHog:", error);
  }
}

/**
 * Get PostHog instance (returns null if not initialized)
 */
export function getPostHog(): typeof posthog | null {
  return isInitialized ? posthog : null;
}

/**
 * Identify a user
 */
export function identifyUser(userId: string, properties?: Record<string, unknown>): void {
  const ph = getPostHog();
  if (ph) {
    ph.identify(userId, properties);
  }
}

/**
 * Reset user identification (on logout)
 */
export function resetUser(): void {
  const ph = getPostHog();
  if (ph) {
    ph.reset();
  }
}

/**
 * Capture a custom event
 */
export function captureEvent(eventName: string, properties?: Record<string, unknown>): void {
  const ph = getPostHog();
  if (ph) {
    ph.capture(eventName, properties);
  }
}

/**
 * Capture a pageview event
 */
export function capturePageview(pageName: string, properties?: Record<string, unknown>): void {
  const ph = getPostHog();
  if (ph) {
    ph.capture("$pageview", {
      $current_url: pageName,
      ...properties,
    });
  }
}

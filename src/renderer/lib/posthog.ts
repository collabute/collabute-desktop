/**
 * PostHog Analytics initialization
 * Uses the full bundle (module.full.no-external.js) due to Electron's context isolation
 */

// eslint-disable-next-line import/no-unresolved
import posthog from "posthog-js/dist/module.full.no-external.js";

let isInitialized = false;

// Throttling state to prevent excessive event captures
const eventThrottleMap = new Map<string, number>();
const THROTTLE_MS = 1000; // Minimum 1 second between same events
const MAX_EVENTS_PER_SECOND = 5;
let eventCountThisSecond = 0;
let lastSecondTimestamp = 0;

/**
 * Check if an event should be throttled
 */
function shouldThrottleEvent(eventName: string): boolean {
  const now = Date.now();
  
  // Reset counter every second
  if (now - lastSecondTimestamp >= 1000) {
    eventCountThisSecond = 0;
    lastSecondTimestamp = now;
  }
  
  // Global rate limit
  if (eventCountThisSecond >= MAX_EVENTS_PER_SECOND) {
    return true;
  }
  
  // Per-event throttling (same event can't fire more than once per THROTTLE_MS)
  const lastEventTime = eventThrottleMap.get(eventName) ?? 0;
  if (now - lastEventTime < THROTTLE_MS) {
    return true;
  }
  
  return false;
}

/**
 * Record an event for throttling purposes
 */
function recordEventForThrottling(eventName: string): void {
  eventThrottleMap.set(eventName, Date.now());
  eventCountThisSecond++;
}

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
    return;
  }

  try {
    posthog.init(apiKey, {
      api_host: host,
      // Disable autocapture for Electron apps (we'll track manually)
      autocapture: false,
      // Capture pageviews manually since Electron doesn't have real pages
      capture_pageview: false,
      // Persist across sessions
      persistence: "localStorage",
      // Disable automatic session recording
      disable_session_recording: true,
    });

    isInitialized = true;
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
 * Capture a custom event (with throttling)
 */
export function captureEvent(eventName: string, properties?: Record<string, unknown>): void {
  const ph = getPostHog();
  if (!ph) return;
  
  if (shouldThrottleEvent(eventName)) {
    // Silently skip - don't log to avoid console spam
    return;
  }
  
  recordEventForThrottling(eventName);
  ph.capture(eventName, properties);
}

/**
 * Capture a pageview event (with throttling)
 */
export function capturePageview(pageName: string, properties?: Record<string, unknown>): void {
  const ph = getPostHog();
  if (!ph) return;
  
  const eventKey = `$pageview:${pageName}`;
  if (shouldThrottleEvent(eventKey)) {
    return;
  }
  
  recordEventForThrottling(eventKey);
  ph.capture("$pageview", {
    $current_url: pageName,
    ...properties,
  });
}

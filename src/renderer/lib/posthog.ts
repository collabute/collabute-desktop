/**
 * PostHog Analytics initialization
 * Uses the full browser bundle so external extensions (replay/error autocapture)
 * can lazy-load correctly in Electron.
 */

// eslint-disable-next-line import/no-unresolved
// eslint-disable-next-line import/no-named-as-default
import posthog from "posthog-js/dist/module.full.js";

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
 * Initialize PostHog analytics with session replay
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
      // Enable session recording for replays
      disable_session_recording: false,
      // Session recording configuration
      session_recording: {
        // Mask all text inputs for privacy (passwords, emails, etc.)
        maskAllInputs: true,
        // Don't mask all text content (we want to see UI state)
        // Block elements with this class from recording
        blockClass: "ph-no-capture",
        // Ignore elements with this class
        ignoreClass: "ph-ignore",
        // Sample rate (1.0 = 100% of sessions)
      },
      // Enable error tracking
      capture_exceptions: true,
      // Enable dead clicks tracking (clicks that don't do anything)
      capture_dead_clicks: true,
      loaded: (ph) => {
        // Force start replay to avoid silent skips from sampling/linked-flag triggers.
        ph.startSessionRecording({
          sampling: true,
          linked_flag: true,
          url_trigger: true,
          event_trigger: true,
        });

        // Ensure uncaught errors and rejections are automatically captured.
        ph.startExceptionAutocapture({
          capture_unhandled_errors: true,
          capture_unhandled_rejections: true,
          capture_console_errors: true,
        });
      },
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
export function identifyUser(
  userId: string,
  properties?: Record<string, unknown>
): void {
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
export function captureEvent(
  eventName: string,
  properties?: Record<string, unknown>
): void {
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
export function capturePageview(
  pageName: string,
  properties?: Record<string, unknown>
): void {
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

/**
 * Get the current session ID for linking logs to session replay
 */
export function getSessionId(): string | null {
  const ph = getPostHog();
  if (!ph) return null;

  return ph.get_session_id() ?? null;
}

/**
 * Get the current distinct ID (user identifier)
 */
export function getDistinctId(): string | null {
  const ph = getPostHog();
  if (!ph) return null;

  return ph.get_distinct_id() ?? null;
}

/**
 * Get the session replay URL for the current session
 * @param withTimestamp - Include timestamp to link to current moment
 * @param timestampLookBack - Seconds to look back for timestamp (default: 30)
 */
export function getSessionReplayUrl(
  withTimestamp = false,
  timestampLookBack = 30
): string | null {
  const ph = getPostHog();
  if (!ph) return null;

  return (
    ph.get_session_replay_url({ withTimestamp, timestampLookBack }) ?? null
  );
}

/**
 * Start session recording manually
 */
export function startSessionRecording(): void {
  const ph = getPostHog();
  if (ph) {
    // Force replay start, bypassing linked-flag/sampling gates when needed.
    ph.startSessionRecording({
      sampling: true,
      linked_flag: true,
      url_trigger: true,
      event_trigger: true,
    });
  }
}

/**
 * Log replay diagnostics (dev only) to verify SDK runtime state.
 */
export function logPostHogDiagnostics(label = "runtime"): void {
  if (!import.meta.env.DEV) return;

  const ph = getPostHog();
  if (!ph) {
    console.info("[PostHog][diag]", label, "not_initialized");
    return;
  }

  const phAny = ph as unknown as {
    config?: { disable_external_dependency_loading?: boolean };
    sessionRecording?: { status?: string; started?: boolean };
  };
  const w = window as unknown as {
    __PosthogExtensions__?: {
      rrweb?: { record?: unknown };
      initSessionRecording?: unknown;
      loadExternalDependency?: unknown;
    };
  };

  const diagnostics = {
    recordingStarted: ph.sessionRecordingStarted(),
    sessionId: ph.get_session_id() ?? null,
    distinctId: ph.get_distinct_id() ?? null,
    replayUrl: ph.get_session_replay_url({ withTimestamp: true }) ?? null,
    remoteReplayConfig:
      (ph.get_property("$session_recording_remote_config") as
        | Record<string, unknown>
        | null
        | undefined) ?? null,
    internalReplayStatus: phAny.sessionRecording?.status ?? null,
    internalReplayStarted: phAny.sessionRecording?.started ?? null,
    disableExternalDependencyLoading:
      phAny.config?.disable_external_dependency_loading ?? null,
    hasPosthogExtensionLoader: Boolean(
      w.__PosthogExtensions__?.loadExternalDependency
    ),
    hasPosthogRrweb: Boolean(w.__PosthogExtensions__?.rrweb?.record),
    hasPosthogInitSessionRecording: Boolean(
      w.__PosthogExtensions__?.initSessionRecording
    ),
  };

  console.info("[PostHog][diag]", label, diagnostics);
  // Also emit JSON for Electron's forwarded console logs (avoids [object Object]).
  console.info(
    "[PostHog][diag:json]",
    JSON.stringify({ label, ...diagnostics })
  );
}

/**
 * Stop session recording manually
 */
export function stopSessionRecording(): void {
  const ph = getPostHog();
  if (ph) {
    ph.stopSessionRecording();
  }
}

/**
 * Check if session recording is currently active
 */
export function isSessionRecordingActive(): boolean {
  const ph = getPostHog();
  if (!ph) return false;

  return ph.sessionRecordingStarted() ?? false;
}

/**
 * Severity levels for error tracking
 */
export type ErrorSeverity = "fatal" | "error" | "warning" | "info";

/**
 * Error context for structured error reporting
 */
export interface ErrorContext {
  /** Component or module where the error occurred */
  component?: string;
  /** Action being performed when error occurred */
  action?: string;
  /** Additional context data */
  [key: string]: unknown;
}

/**
 * Capture an exception with context for PostHog error tracking
 * This is linked to session replay so you can see exactly what the user did
 */
export function captureException(
  error: Error | string,
  severity: ErrorSeverity = "error",
  context?: ErrorContext
): void {
  const ph = getPostHog();
  if (!ph) return;

  const errorObj = typeof error === "string" ? new Error(error) : error;

  // Use PostHog's native exception API so issues appear in Error Tracking.
  ph.captureException(errorObj, {
    $exception_level: severity,
    $exception_source: "renderer",
    ...context,
  });
}

/**
 * Capture a fatal error (app crash level)
 */
export function captureFatalError(error: Error, context?: ErrorContext): void {
  captureException(error, "fatal", context);
}

/**
 * Capture a warning (non-blocking issue)
 */
export function captureWarning(message: string, context?: ErrorContext): void {
  captureException(message, "warning", context);
}

/**
 * Capture a handled error (caught and recovered from)
 */
export function captureHandledError(
  error: Error,
  context?: ErrorContext
): void {
  captureException(error, "info", { ...context, handled: true });
}

/**
 * Shutdown PostHog and flush any pending events
 * Call before the app window unloads to avoid losing buffered events
 */
export function shutdownPostHog(): void {
  const ph = getPostHog();
  if (ph) {
    isInitialized = false;
  }
}

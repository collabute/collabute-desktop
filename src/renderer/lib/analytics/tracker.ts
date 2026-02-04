/**
 * Core analytics tracking functions
 */

import { captureEvent } from "../posthog";
import { ERROR_EVENTS, PERFORMANCE_EVENTS } from "./events";
import type {
  BaseEventProperties,
  RecordingEventProperties,
  MeetingEventProperties,
  TicketEventProperties,
  SearchEventProperties,
  AIEventProperties,
  ErrorEventProperties,
  PerformanceEventProperties,
} from "./types";
import type { AnalyticsEventName } from "./events";

// Generate session ID (persists for app session)
let sessionId: string | null = null;

function getSessionId(): string {
  if (!sessionId) {
    sessionId = `session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }
  return sessionId;
}

/**
 * Get current user context from window (if available)
 */
function getUserContext(): Partial<BaseEventProperties> {
  // Try to get user info from window.collabute if available
  // This will be populated when user is authenticated
  return {
    sessionId: getSessionId(),
    timestamp: Date.now(),
  };
}

/**
 * Track a custom event with properties
 */
export function trackEvent(
  eventName: AnalyticsEventName | string,
  properties?: BaseEventProperties,
): void {
  const context = getUserContext();
  const enrichedProperties = {
    ...context,
    ...properties,
  };

  captureEvent(eventName, enrichedProperties);
}

/**
 * Track a pageview event
 */
export function trackPageview(
  pageName: string,
  properties?: BaseEventProperties,
): void {
  const context = getUserContext();
  const enrichedProperties = {
    ...context,
    ...properties,
  };

  captureEvent("$pageview", {
    $current_url: pageName,
    ...enrichedProperties,
  });
}

/**
 * Track a user action
 */
export function trackUserAction(
  action: string,
  context: Partial<BaseEventProperties>,
): void {
  trackEvent(`User_Action_${action}`, {
    ...context,
    action,
  });
}

/**
 * Track an error event
 */
export function trackError(
  error: Error | string,
  context?: Partial<ErrorEventProperties>,
): void {
  const errorMessage = typeof error === "string" ? error : error.message;
  const errorStack = typeof error === "string" ? undefined : error.stack;

  trackEvent(ERROR_EVENTS.OCCURRED, {
    errorType: typeof error === "string" ? "Unknown" : error.constructor.name,
    errorMessage,
    errorStack,
    ...context,
  });
}

/**
 * Track a performance metric
 */
export function trackPerformance(
  metric: string,
  value: number,
  context?: Partial<PerformanceEventProperties>,
): void {
  // Use a dynamic event name based on metric type
  let eventName: typeof PERFORMANCE_EVENTS[keyof typeof PERFORMANCE_EVENTS] = PERFORMANCE_EVENTS.MEASURED_API_LATENCY;
  if (metric.includes("search")) {
    eventName = PERFORMANCE_EVENTS.SLOW_SEARCH;
  } else if (metric.includes("load")) {
    eventName = PERFORMANCE_EVENTS.SLOW_LOAD;
  } else if (metric.includes("processing")) {
    eventName = PERFORMANCE_EVENTS.SLOW_PROCESSING;
  }
  
  trackEvent(eventName, {
    metric,
    value,
    ...context,
  });
}

/**
 * Reset session (call on logout or app restart)
 */
export function resetSession(): void {
  sessionId = null;
}

/**
 * Core analytics tracking functions
 */

import {
  captureEvent,
  captureException,
  capturePageview,
  type ErrorContext,
  type ErrorSeverity,
} from "@renderer/lib/posthog";
import { ERROR_EVENTS, PERFORMANCE_EVENTS } from "./events";
import { trackBehaviorFromAnalyticsEvent } from "./behavior";
import type {
  BaseEventProperties,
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
  properties?: BaseEventProperties
): void {
  const context = getUserContext();
  const enrichedProperties = {
    ...context,
    ...properties,
  };

  captureEvent(eventName, enrichedProperties);
  trackBehaviorFromAnalyticsEvent(eventName, enrichedProperties);
}

/**
 * Track a pageview event
 */
export function trackPageview(
  pageName: string,
  properties?: BaseEventProperties
): void {
  const context = getUserContext();
  const enrichedProperties = {
    ...context,
    ...properties,
  };

  capturePageview(pageName, enrichedProperties);
  trackBehaviorFromAnalyticsEvent("$pageview", {
    $current_url: pageName,
    ...enrichedProperties,
  });
}

/**
 * Track a user action
 */
export function trackUserAction(
  action: string,
  context: Partial<BaseEventProperties>
): void {
  trackEvent(`User_Action_${action}`, {
    ...context,
    action,
  });
}

/**
 * Track an error event using PostHog's native exception tracking
 * This provides better stack trace parsing and session replay integration
 */
export function trackError(
  error: Error | string,
  context?: Partial<ErrorEventProperties>,
  severity: ErrorSeverity = "error"
): void {
  const errorObj = typeof error === "string" ? new Error(error) : error;

  // Use PostHog's native exception capture for better integration
  captureException(errorObj, severity, context as ErrorContext);

  // Also track as a custom event for backwards compatibility with existing dashboards
  trackEvent(ERROR_EVENTS.OCCURRED, {
    errorType: errorObj.constructor.name,
    errorMessage: errorObj.message,
    errorStack: errorObj.stack,
    severity,
    ...context,
  });
}

/**
 * Track a fatal/crash-level error
 */
export function trackFatalError(
  error: Error,
  context?: Partial<ErrorEventProperties>
): void {
  trackError(error, context, "fatal");
}

/**
 * Track a warning (non-blocking issue)
 */
export function trackWarning(
  message: string,
  context?: Partial<ErrorEventProperties>
): void {
  trackError(message, context, "warning");
}

/**
 * Track a performance metric
 */
export function trackPerformance(
  metric: string,
  value: number,
  context?: Partial<PerformanceEventProperties>
): void {
  // Use a dynamic event name based on metric type
  let eventName: (typeof PERFORMANCE_EVENTS)[keyof typeof PERFORMANCE_EVENTS] =
    PERFORMANCE_EVENTS.MEASURED_API_LATENCY;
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

/**
 * React hooks for analytics tracking
 */

import { useCallback } from "react";
import {
  trackEvent,
  trackPageview,
  trackUserAction,
  trackError,
  trackPerformance,
} from "./tracker";
import type { BaseEventProperties } from "./types";
import type { AnalyticsEventName } from "./events";

/**
 * Main analytics hook providing all tracking functions
 */
export function useAnalytics() {
  const track = useCallback(
    (
      eventName: AnalyticsEventName | string,
      properties?: BaseEventProperties
    ) => {
      trackEvent(eventName, properties);
    },
    []
  );

  const trackPage = useCallback(
    (pageName: string, properties?: BaseEventProperties) => {
      trackPageview(pageName, properties);
    },
    []
  );

  const trackAction = useCallback(
    (action: string, context?: Partial<BaseEventProperties>) => {
      trackUserAction(action, context ?? {});
    },
    []
  );

  const trackErr = useCallback(
    (error: Error | string, context?: Partial<BaseEventProperties>) => {
      trackError(error, context);
    },
    []
  );

  const trackPerf = useCallback(
    (metric: string, value: number, context?: Partial<BaseEventProperties>) => {
      trackPerformance(metric, value, context);
    },
    []
  );

  return {
    track,
    trackPage,
    trackAction,
    trackError: trackErr,
    trackPerformance: trackPerf,
  };
}

/**
 * Hook for tracking a single event
 */
export function useTrackEvent() {
  return useCallback(
    (
      eventName: AnalyticsEventName | string,
      properties?: BaseEventProperties
    ) => {
      trackEvent(eventName, properties);
    },
    []
  );
}

/**
 * Hook for tracking pageviews (enhanced version of existing hook)
 */
export function useTrackPageview() {
  return useCallback((pageName: string, properties?: BaseEventProperties) => {
    trackPageview(pageName, properties);
  }, []);
}

/**
 * Hook for tracking user actions
 */
export function useTrackUserAction() {
  return useCallback(
    (action: string, context?: Partial<BaseEventProperties>) => {
      trackUserAction(action, context ?? {});
    },
    []
  );
}

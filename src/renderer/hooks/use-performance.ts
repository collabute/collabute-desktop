import { useEffect, useRef } from "react";
import { performanceMetrics } from "../lib/performance/metrics";

/**
 * Hook to track component render performance
 */
export function usePerformanceTracking(componentName: string): void {
  const renderCountRef = useRef(0);

  useEffect(() => {
    renderCountRef.current += 1;
    performanceMetrics.markRenderStart(componentName);

    return () => {
      performanceMetrics.markRenderEnd(componentName);
    };
  });
}

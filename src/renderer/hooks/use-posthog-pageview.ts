import { useEffect, useRef } from "react";
import { capturePageview } from "../lib/posthog";

/**
 * Hook to track pageview events when view changes
 * Since Electron apps don't have real page navigations, we track view changes manually
 */
export function usePostHogPageview(pageName: string, properties?: Record<string, unknown>): void {
  const prevPageNameRef = useRef<string | null>(null);

  useEffect(() => {
    // Only track if page name changed
    if (prevPageNameRef.current !== pageName) {
      capturePageview(pageName, properties);
      prevPageNameRef.current = pageName;
    }
  }, [pageName, properties]);
}

import { useEffect, useRef } from "react";
import { trackPageview } from "@renderer/lib/analytics/tracker";

/**
 * Hook to track pageview events when view changes
 * Since Electron apps don't have real page navigations, we track view changes manually
 * Note: Only tracks on pageName changes - properties are captured but don't trigger re-tracking
 */
export function usePostHogPageview(
  pageName: string,
  properties?: Record<string, unknown>
): void {
  const prevPageNameRef = useRef<string | null>(null);
  const propertiesRef = useRef(properties);

  // Update properties ref without triggering effect
  propertiesRef.current = properties;

  useEffect(() => {
    // Only track if page name actually changed
    if (prevPageNameRef.current !== pageName) {
      trackPageview(pageName, propertiesRef.current);
      prevPageNameRef.current = pageName;
    }
  }, [pageName]); // Only depend on pageName, not properties
}

/**
 * Hook to sync PostHog session context from renderer to main process
 * This links main process logs with session replay
 */

import { useEffect, useRef } from "react";
import {
  getSessionId,
  getDistinctId,
  startSessionRecording,
  logPostHogDiagnostics,
} from "@renderer/lib/posthog";

/**
 * Syncs the PostHog session context to the main process
 * Call this hook when the app is authenticated to link logs with session replay
 */
export function usePostHogSessionSync(isAuthenticated: boolean): void {
  const lastSyncedRef = useRef<{
    sessionId: string | null;
    distinctId: string | null;
  }>({
    sessionId: null,
    distinctId: null,
  });

  useEffect(() => {
    if (!isAuthenticated) {
      // Clear session context when logged out
      window.collabute.posthog
        .setSessionContext(null, null)
        .catch(console.error);
      lastSyncedRef.current = { sessionId: null, distinctId: null };
      return;
    }

    // Initial sync
    const syncSessionContext = () => {
      // Re-arm replay after authentication in case project-side controls blocked it pre-login.
      startSessionRecording();
      logPostHogDiagnostics("session_sync");

      const sessionId = getSessionId();
      const distinctId = getDistinctId();

      // Only sync if changed
      if (
        sessionId !== lastSyncedRef.current.sessionId ||
        distinctId !== lastSyncedRef.current.distinctId
      ) {
        window.collabute.posthog
          .setSessionContext(sessionId, distinctId)
          .catch(console.error);
        lastSyncedRef.current = { sessionId, distinctId };
      }
    };

    // Sync immediately
    syncSessionContext();

    // Sync periodically (session ID can change)
    const interval = setInterval(syncSessionContext, 30000);

    return () => clearInterval(interval);
  }, [isAuthenticated]);
}

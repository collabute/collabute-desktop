import { useCallback, useEffect, useState } from "react";
type NetworkStatus = {
  isOnline: boolean;
  /** Force a fresh read of the main-process NetworkMonitor status. */
  refresh: () => void;
};

export function useNetworkStatus(): NetworkStatus {
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);

  const updateStatus = useCallback((status: boolean) => {
    setIsOnline((current) => {
      if (current === status) return current;
      return status;
    });
  }, []);

  const refresh = useCallback(() => {
    window.collabute.network
      .getStatus()
      .then(updateStatus)
      .catch((error) => {
        console.warn("[NetworkStatus] Failed to refresh status:", error);
      });
  }, [updateStatus]);

  useEffect(() => {
    const handleBrowserOnline = () => updateStatus(true);
    const handleBrowserOffline = () => updateStatus(false);

    window.addEventListener("online", handleBrowserOnline);
    window.addEventListener("offline", handleBrowserOffline);

    let unsubscribeIpc: (() => void) | null = null;
    try {
      unsubscribeIpc = window.collabute.network.onStatusChange(updateStatus);
    } catch (error) {
      console.warn("[NetworkStatus] IPC subscription failed:", error);
    }

    refresh();

    return () => {
      window.removeEventListener("online", handleBrowserOnline);
      window.removeEventListener("offline", handleBrowserOffline);
      unsubscribeIpc?.();
    };
  }, [updateStatus, refresh]);

  return { isOnline, refresh };
}

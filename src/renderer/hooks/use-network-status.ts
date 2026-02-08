import { useEffect, useState } from "react";
import { onlineManager } from "@tanstack/react-query";

type NetworkStatus = {
  isOnline: boolean;
};

export function useNetworkStatus(): NetworkStatus {
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);

  useEffect(() => {
    const updateStatus = (status: boolean) => {
      setIsOnline((current) => {
        if (current === status) return current;
        onlineManager.setOnline(status);
        return status;
      });
    };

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

    window.collabute.network
      .getStatus()
      .then(updateStatus)
      .catch((error) => {
        console.warn("[NetworkStatus] Failed to get initial status:", error);
      });

    return () => {
      window.removeEventListener("online", handleBrowserOnline);
      window.removeEventListener("offline", handleBrowserOffline);
      unsubscribeIpc?.();
    };
  }, []);

  return { isOnline };
}

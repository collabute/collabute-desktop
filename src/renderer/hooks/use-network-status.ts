import { useCallback, useEffect, useState } from "react";
type NetworkStatus = {
  isOnline: boolean;
  /** Force a fresh read of the main-process NetworkMonitor status. */
  refresh: () => void;
};

type NetworkBridge = Window["collabute"]["network"];

// The preload `collabute` bridge is exposed with `contextBridge` in
// src/preload/index.ts. It can be absent when the renderer mounts before the
// bridge lands, or on a renderer/preload version skew. Reading
// `window.collabute.network.*` directly then throws
// "Cannot read properties of undefined (reading 'network')" inside React's
// effect commit. Access the network bridge through this guard so every caller
// can degrade gracefully instead of crashing at mount.
function getNetworkBridge(): NetworkBridge | undefined {
  return (window as { collabute?: { network?: NetworkBridge } }).collabute
    ?.network;
}

// Poll interval used to re-check the bridge until the preload exposes it, so
// the network status subscription recovers once the bridge arrives.
const NETWORK_BRIDGE_RETRY_MS = 200;

export function useNetworkStatus(): NetworkStatus {
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);

  const updateStatus = useCallback((status: boolean) => {
    setIsOnline((current) => {
      if (current === status) return current;
      return status;
    });
  }, []);

  const refresh = useCallback(() => {
    const network = getNetworkBridge();
    if (typeof network?.getStatus !== "function") return;
    network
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
    let retryTimer: number | null = null;

    // Guard the preload bridge: if the renderer mounts before
    // `collabute.network` is exposed, reading it throws inside the effect
    // commit and the hook comes up dead. Retry until the bridge lands so the
    // subscription and status recover on their own.
    const subscribe = () => {
      const network = getNetworkBridge();
      if (typeof network?.onStatusChange !== "function") {
        retryTimer = window.setTimeout(subscribe, NETWORK_BRIDGE_RETRY_MS);
        return;
      }
      try {
        unsubscribeIpc = network.onStatusChange(updateStatus);
      } catch (error) {
        console.warn("[NetworkStatus] IPC subscription failed:", error);
      }
      refresh();
    };

    subscribe();

    return () => {
      window.removeEventListener("online", handleBrowserOnline);
      window.removeEventListener("offline", handleBrowserOffline);
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
      unsubscribeIpc?.();
    };
  }, [updateStatus, refresh]);

  return { isOnline, refresh };
}
